// Times are seconds on the same clock as the audio samples.
export const FPS = 60
export const WINDOW_SECONDS = 2.8
export const LEAVE_AT = 15
export const END_AT = 34
export const NOTES = ['前奏', '主鸣', '尾音']
export const CALLS = [
  { start: 4, turn: 8.35, contact: 11.95, needed: [0.42, 0.52, 0.73] },
  { start: 21, turn: 25.4, contact: 28.9, needed: [0.16, 0.22, 0.28] },
]
export const CUTS = [0, 1.75, 4.35, 6.5]
export const clamp = (x) => Math.max(0, Math.min(1, x))
export const smooth = (a, b, x) => {
  const v = clamp((x - a) / (b - a))
  return v * v * (3 - 2 * v)
}
export function encounter(t) {
  const index = t >= 17 ? 1 : 0
  const call = CALLS[index]
  const offset = t - call.start
  const delta = t - call.contact
  const part = CUTS.findIndex((cut, i) => offset >= cut && offset < CUTS[i + 1])
  const alert = t >= call.turn && delta < 1.3
  const turn = smooth(call.turn - 0.35, call.turn + 0.85, t) * (1 - smooth(1.25, 3, delta))
  const near = smooth(-2.8, 0.05, delta) * (1 - smooth(1.3, 3.4, delta))
  return { index, call, offset, delta, part, alert, turn, near }
}
export function clarity(e, opening) {
  const needed = e.call.needed[Math.max(0, e.part)]
  return Math.min(1.25, opening / needed)
}
// A slightly late start is forgivable. The tail only counts as it dies away.
const required = [0.78, 0.84, 0.95]
export function coverage(take, i) {
  return clamp(take.clear[i] / ((CUTS[i + 1] - CUTS[i]) * FPS * required[i]))
}
export const complete = (take) => take && take.clear.every((_, i) => coverage(take, i) === 1)
export function bestIndex(tapes) {
  const score = (tape) =>
    tape.clear.reduce((sum, _, i) => sum + coverage(tape, i), 0) +
    Math.min(0.0001, tape.heard.reduce((sum, samples) => sum + samples, 0) / 1e7)
  return tapes.reduce((best, tape, i) => (score(tape) >= score(tapes[best]) ? i : best), 0)
}
function counters() {
  return { clear: [0, 0, 0], heard: [0, 0, 0] }
}
function newTape() {
  const scores = CALLS.map(counters)
  return { ...scores[0], scores, blocks: [], samples: 0 }
}
export class Night {
  constructor() {
    this.frame = 0
    this.started = false
    this.opening = 0
    this.tapes = []
    this.active = null
    this.outcome = null
    this.signal = 0
  }
  get time() {
    return this.frame / FPS
  }
  get canLeave() {
    return this.time >= LEAVE_AT && this.opening === 0 && !this.outcome
  }
  get best() {
    return this.tapes[bestIndex(this.tapes)]
  }
  save() {
    if (this.active?.blocks.length) {
      const { scores } = this.active
      Object.assign(this.active, scores[bestIndex(scores)])
      this.tapes.push(this.active)
    }
    this.active = null
  }
  leave() {
    if (!this.canLeave) return
    this.endSafely()
  }
  endSafely() {
    this.save()
    this.outcome = complete(this.best) ? 'complete' : this.best ? 'partial' : 'empty'
  }
  // One continuous take must cover one call. A key held across the quiet interval
  // keeps recording, but scores from two different calls never get spliced.
  tick(input, mixer) {
    if (this.outcome) return
    const move = Number(input.down) - Number(input.up)
    if (move > 0 || input.record) this.started = true
    const prev = this.opening
    this.opening = clamp(this.opening + move / (FPS * WINDOW_SECONDS))
    if (this.opening < 1e-6) this.opening = 0
    if (this.opening > 0.999999) this.opening = 1
    const e = encounter(this.time)
    if (!input.record) this.save()
    if (input.record && !this.active) this.active = newTape()
    const block = mixer.render(this.started ? this.time : -1, e, this.opening, prev)
    this.signal = mixer.level
    if (this.active) {
      this.active.blocks.push(block)
      this.active.samples += block.length
      if (e.part >= 0) {
        const score = this.active.scores[e.index]
        Object.assign(this.active, score)
        score.heard[e.part]++
        if (clarity(e, this.opening) >= 1) score.clear[e.part]++
      }
    }
    // Threat persists through the breath against the pane, including a premature reopen.
    if (e.delta >= 0 && e.delta < 1.3 && this.opening > 0) {
      this.outcome = 'interrupted'
      this.active = null
      return block
    }
    if (this.started) this.frame++
    if (this.time >= END_AT) this.endSafely()
    return block
  }
}
