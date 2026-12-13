import { FPS, CUTS, smooth, clamp, clarity } from './night.js'

export const RATE = 24000
const TAU = 2 * Math.PI
const steps = [1.1, 3.25, 7.9, 10.6, 14.45, 17.8, 19.7, 24.9, 27.7, 31.25]
export function impact(t) {
  let v = 0
  for (const beat of steps) if (t >= beat) v += Math.exp((beat - t) * 5.7)
  return v
}
export function envelope(e) {
  if (e.part < 0) return 0
  return smooth(0, 0.23, e.offset - CUTS[e.part]) * smooth(0, 0.38, CUTS[e.part + 1] - e.offset)
}

// Synthesize the outside sound, glass/roof response and window motor once.
// The exact mono PCM sent to the output bus is also the field recorder input.
export class Soundscape {
  constructor() {
    this.seed = 45214
    this.tick = 0
    this.wind = this.color = this.thunder = this.breath = 0
    this.voice = this.phase = this.low = this.drift = 0
    this.drop = this.dropPitch = this.dp = this.level = 0
    this.echo = new Float32Array(8279)
    this.latch = 0
    this.gap = 0
  }
  noise() {
    this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0
    return this.seed / 2147483648 - 1
  }
  render(t, e, opening, prev) {
    const out = new Float32Array(RATE / FPS)
    const moving = opening !== prev
    if (moving && !opening) this.latch = 1
    const strength = t < 0 ? 0 : impact(t)
    const call = envelope(e)
    const warning = e.alert && e.delta < 0
    const time = this.tick / RATE
    const inhale = e.near * (0.45 + 0.55 * Math.cos(e.delta * 4)) + e.turn * 0.3
    const leak = Math.sqrt(opening)
    const target = 0.024 + 0.94 * smooth(0, 1.28, clarity(e, opening))
    const idle = t < 0 ? (time % 8) - 1 : t - 0.2
    const moan = smooth(0, 0.9, idle) * smooth(3.3, 1, idle)
    const note = Math.max(0, e.part)
    const u = clamp((e.offset - CUTS[note]) / (CUTS[note + 1] - CUTS[note]))
    const pitch = [
      82 + 53 * smooth(0, 0.78, u) - 7 * u,
      125 + 71 * Math.sin(u * 2.75) - 16 * smooth(0.63, 0.82, u),
      274 - 148 * u + 36 * Math.sin(u * 4.6),
    ][note]
    const freq = (call > 0 ? pitch : 106 + 12 * Math.sin(time * 2)) * (1 + 0.024 * Math.sin(time * 26))
    const distance = e.index === 0 ? 0.8 : 1
    const beat = warning ? Math.pow(0.5 + 0.5 * Math.cos(e.delta * 12), 6) : 0
    const ends = note === 2 ? Math.sin(u * Math.PI) : 0
    const rumble = (call + e.near * 0.4) * (0.049 + 0.022 * Math.sin(13.8 * time))
    const wind = 0.043 + leak * 0.072 + 0.016 * Math.sin(time * 1.4)
    let rms = 0
    for (let i = 0; i < out.length; i++) {
      const x = this.tick / RATE
      const white = this.noise()
      this.color += 0.23 * (white - this.color)
      this.wind += 0.009 * (white - this.wind)
      this.thunder += 0.018 * (this.wind - this.thunder)
      this.breath += 0.051 * (this.noise() - this.breath)
      if (this.noise() > 0.9986) {
        this.drop = 0.017 + 0.03 * this.noise()
        this.dropPitch = 900 + this.noise() * 600
      }
      this.dp += (this.dropPitch * TAU) / RATE
      this.drop *= 0.992
      this.gap += (target - this.gap) * 0.0016
      const rain =
        wind * this.color +
        this.wind * 0.18 +
        (0.004 + 0.014 * leak) * white +
        this.drop * Math.sin(this.dp)
      const bass = Math.sin(TAU * (43 * x + 0.8 * Math.sin(x * 6)))
      const ground = this.thunder * (1.38 + strength * 2.9) + bass * (strength * 0.18 + beat * 0.075)
      const breath = inhale * (this.breath * 0.53 + 0.071 * Math.sin(328 * x + 4 * Math.sin(17 * x)))
      const motor = moving ? 0.023 * Math.sin(x * 625 + Math.sin(41 * x)) + 0.037 * this.color : 0
      this.drift += 0.0015 * (this.color - this.drift)
      this.phase += (TAU * freq * (1 + this.drift * 0.58)) / RATE
      this.low += (TAU * (freq * 0.249 + 1.41 + 1.9 * Math.sin(x * 4.9))) / RATE
      const p = this.phase
      const throat = Math.sin(p * 0.5 + 0.38 * Math.sin(31 * x)) * 0.6 + Math.sin(p) * 0.65
      const harmonics =
        Math.sin(p * 2 + 0.6 * Math.sin(x * 8)) * 0.65 +
        Math.sin(p * 3.006) * 0.42 +
        Math.sin(p * 4.997 + Math.sin(37 * x)) * 0.31 +
        Math.sin(p * 7 + white * 0.15) * 0.12
      const cry = ends * (0.044 * Math.sin(p * 3.01 + Math.sin(41 * x)) + 0.035 * Math.sin(p * 1.493))
      const growl =
        (0.86 + 0.14 * Math.sin(x * 47 + this.drift * 21)) * Math.sin(this.low + this.breath * 0.73)
      const voice =
        (call * distance + moan * 0.42) *
          (0.118 * throat + 0.087 * harmonics + 0.033 * this.breath + cry) +
        rumble * growl
      const pos = this.tick % this.echo.length
      const reflected = this.echo[pos]
      this.echo[pos] = voice + reflected * 0.41
      const raw = voice + reflected * 0.32
      this.voice += 0.024 * (raw - this.voice)
      const filtered = this.voice * 0.46 + this.gap * (raw - this.voice * 0.22)
      const latch = this.latch * (0.126 * Math.sin(x * 640) + 0.18 * white)
      this.latch *= 0.9986
      const mix = rain + motor + ground + breath + filtered + latch
      const sample = mix / (1 + Math.abs(mix) * 0.58)
      out[i] = sample
      rms += sample * sample
      this.tick++
    }
    this.level = clamp(Math.sqrt(rms / out.length) * 8)
    return out
  }
}

export function samples(tape) {
  const pcm = new Float32Array(tape.samples)
  let start = 0
  for (const block of tape.blocks) {
    pcm.set(block, start)
    start += block.length
  }
  return pcm
}
export function wav(tape) {
  const data = samples(tape)
  const view = new DataView(new ArrayBuffer(44 + data.length * 2))
  const str = (at, value) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  const word = (at, n) => view.setUint16(at, n, true)
  const size = (at, n) => view.setUint32(at, n, true)
  str(0, 'RIFF')
  size(4, 36 + data.length * 2)
  str(8, 'WAVEfmt ')
  size(16, 16)
  word(20, 1)
  word(22, 1)
  size(24, RATE)
  size(28, RATE * 2)
  word(32, 2)
  word(34, 16)
  str(36, 'data')
  size(40, data.length * 2)
  data.forEach((v, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true))
  return new Blob([view.buffer], { type: 'audio/wav' })
}

export class AudioBus {
  constructor() {
    this.ctx = new AudioContext()
    this.master = this.ctx.createGain()
    this.master.connect(this.ctx.destination)
    this.reset()
  }
  mute(value) {
    this.master.gain.setTargetAtTime(value ? 0 : 0.84, this.ctx.currentTime, 0.012)
  }
  reset() {
    this.channel?.disconnect()
    this.channel = this.ctx.createGain()
    this.channel.connect(this.master)
    this.next = this.ctx.currentTime + 0.025
    this.stop()
  }
  play(pcm, at) {
    const b = this.ctx.createBuffer(1, pcm.length, RATE)
    b.copyToChannel(pcm, 0)
    const s = this.ctx.createBufferSource()
    s.buffer = b
    s.connect(this.channel)
    s.start(at)
    return s
  }
  pump(night, input, mixer) {
    const now = this.ctx.currentTime
    if (this.next < now - 0.25) this.next = now + 0.015
    // Rebase a late queue as a unit so adjacent blocks never play on top of each other.
    if (this.next < now) this.next = now + 0.005
    while (this.next < now + 0.085 && !night.outcome) {
      const block = night.tick(input, mixer)
      this.play(block, this.next)
      this.next += 1 / FPS
    }
  }
  replay(tape) {
    this.stop()
    this.start = this.ctx.currentTime
    this.current = this.play(samples(tape), this.start)
    this.current.onended = () => {
      this.current = null
    }
  }
  stop() {
    if (this.current) {
      this.current.onended = null
      this.current.stop()
      this.current = null
    }
  }
}
