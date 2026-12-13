import { Night, NOTES, CUTS, encounter, coverage, bestIndex, clarity, complete } from './night.js'
import { AudioBus, Soundscape, RATE, wav } from './sound.js'

const $ = (id) => document.getElementById(id)
const show = (id, visible) => {
  $(id).hidden = !visible
}
const set = (el, text) => {
  if (el.textContent !== text) el.textContent = text
}
const icon = (id, name) =>
  $(id)
    .querySelector('use')
    .setAttribute('href', '#' + name)
const pad = (n) => String(Math.floor(n)).padStart(2, '0')
const clock = (seconds) => pad(seconds / 60) + ':' + pad(seconds % 60)
const keys = { up: false, down: false, record: false }
const look = { x: 0, y: 0 }
let night,
  mixer,
  bus,
  draw,
  loading,
  muted = false,
  paused = false
let selected = 0,
  url,
  bars,
  drag,
  time = 0,
  last = performance.now()
const view = () => document.body.dataset.view
function change(page) {
  document.body.dataset.view = page
  show('hud', page === 'game')
  show('result', page === 'result')
  document.activeElement?.blur()
}
function clearInput() {
  keys.up = keys.down = keys.record = false
  drag = null
}
function mute() {
  muted = !muted
  bus?.mute(muted)
  icon('speaker', muted ? 'mute' : 'sound')
  const label = muted ? '开启声音' : '静音'
  $('speaker').setAttribute('aria-label', label)
  $('speaker').title = label + ' (M)'
  $('speaker').blur()
}
$('speaker').onclick = mute
$('expand').onclick = async () => {
  $('expand').blur()
  if (document.fullscreenElement) await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
}
document.addEventListener('fullscreenchange', () => {
  icon('expand', document.fullscreenElement ? 'shrink' : 'full')
  const label = document.fullscreenElement ? '退出全屏' : '全屏'
  $('expand').setAttribute('aria-label', label)
  $('expand').title = label + ' (F)'
})
async function begin() {
  if (loading) return
  loading = true
  $('begin').disabled = true
  set($('begin').querySelector('span'), '正在抵达…')
  set($('loadError'), '')
  try {
    bus ??= new AudioBus()
    await bus.ctx.resume()
    bus.mute(muted)
    bus.reset()
    night = new Night()
    mixer = new Soundscape()
    time = 0
    clearInput()
    look.x = look.y = 0
    if (!draw) {
      const { createScene } = await import('./scene.js')
      draw = await createScene($('drive'))
    }
    draw(time, 1, night, look)
    last = performance.now()
    change('game')
    updateHud()
  } catch (err) {
    console.error(err)
    set($('loadError'), '未能进入林道。请在支持 WebGL 2 和音频的桌面浏览器中重试。')
    change('menu')
  } finally {
    $('begin').disabled = false
    set($('begin').querySelector('span'), '开始观察')
    loading = false
  }
}
$('begin').onclick = $('retry').onclick = begin
function guide() {
  if (loading || $('help').open) return
  paused = view() === 'game'
  if (paused) {
    bus.ctx.suspend()
    clearInput()
  }
  show('quit', paused)
  set($('resume'), paused ? '继续观察' : '知道了')
  set($('help').querySelector('h2'), paused ? '观察暂停' : '观察手册')
  $('help').showModal()
}
$('guide').onclick = $('pauseBtn').onclick = guide
$('closeHelp').onclick = $('resume').onclick = () => $('help').close()
$('help').onclose = () => {
  if (paused && view() === 'game') bus.ctx.resume()
  paused = false
  document.activeElement?.blur()
}
function menu() {
  bus?.reset()
  if (url) URL.revokeObjectURL(url)
  change('menu')
  $('help').close()
  paused = false
  clearInput()
}
$('back').onclick = $('quit').onclick = menu
$('leave').onclick = () => night.leave()

const bindings = { ArrowUp: 'up', ArrowDown: 'down', Space: 'record' }
window.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey || $('help').open) return
  const code = event.code
  if (event.repeat) {
    if (code in bindings) event.preventDefault()
    return
  }
  if (code === 'KeyM') mute()
  if (code === 'KeyF') $('expand').click()
  if (view() === 'menu' && code === 'Enter' && document.activeElement === document.body) begin()
  if (view() !== 'game' || paused) return
  if (code === 'Escape' || code === 'KeyP') guide()
  if (code === 'KeyE') night.leave()
  if (code in bindings) {
    event.preventDefault()
    keys[bindings[code]] = true
  }
})
window.addEventListener('keyup', (e) => {
  if (e.code in bindings) keys[bindings[e.code]] = false
})
window.addEventListener('blur', clearInput)
document.addEventListener('visibilitychange', () => {
  if (document.hidden && view() === 'game') guide()
})
$('drive').onpointerdown = (e) => {
  $('drive').setPointerCapture(e.pointerId)
  drag = { x: e.clientX, y: e.clientY, yaw: look.x, pitch: look.y }
}
$('drive').onpointermove = (e) => {
  if (!drag) return
  const limit = (v, max) => Math.max(-max, Math.min(max, v))
  look.x = limit(drag.yaw + (e.clientX - drag.x) / innerHeight, 0.49)
  look.y = limit(drag.pitch + (e.clientY - drag.y) / innerHeight, 0.31)
}
$('drive').onlostpointercapture = () => {
  drag = null
}
$('drive').ondblclick = () => {
  look.x = look.y = 0
}

function cue(e) {
  const t = night.time
  if (!night.started) return ['林间传来一声低鸣', '按住 ↓ 降下侧窗，松开即停']
  if (e.delta >= 0 && e.delta < 1.3) return ['呼吸声贴着玻璃', '保持车窗紧闭']
  if (e.alert) {
    const risk = night.opening > 0 ? '按住 ↑ 关严侧窗' : '车窗已关严'
    return [
      e.delta < -2.35 ? '它回头了' : '它正逼近车窗',
      e.part === 2 && night.active && coverage(night.active, 2) < 1 ? '尾音未尽　·　' + risk : risk,
    ]
  }
  if (e.delta >= 1.3 && e.delta < 3) return ['脚步渐远', '']
  if (e.part >= 0)
    return [
      NOTES[e.part] + '响起',
      night.active ? (clarity(e, night.opening) >= 1 ? '收音清晰' : '声音模糊') : '按住空格录音',
    ]
  if (t >= 15 && t < 19.5) {
    const tape = night.best
    if (complete(tape)) return ['这一次，鸣声完整', '']
    if (!tape) return ['林子里又有了动静', '']
    const missing = NOTES.filter((_, i) => coverage(tape, i) < 1)
    return ['录音里还缺' + missing.join('、'), '远处传来第二阵脚步声']
  }
  if (t >= 31.9) return ['林道恢复平静', '']
  return e.index
    ? ['它在更近的地方停下了', '鸣声将起']
    : [t < 2 ? '有什么东西在靠近' : '它停下了，鸣声将起', '按住空格，录下完整的一声']
}
const signal = $('signal').getContext('2d')
const notes = [...document.querySelectorAll('.notes span')]
function updateHud() {
  const e = encounter(night.time)
  const tape = night.active || night.best
  const [main, sub] = cue(e)
  $('prompt').classList.toggle('danger', e.alert)
  $('hud').classList.toggle('danger', e.alert && night.opening > 0)
  set($('prompt').firstElementChild, main)
  set($('prompt').lastElementChild, sub)
  show('leave', night.canLeave)
  set($('leave').querySelector('span'), tape ? '带着录音离开' : '安全离开')
  set($('timer'), clock(night.time))
  set($('recordStatus'), night.active ? '● 录音中' : tape ? '已保存' : '待机')
  $('recordStatus').classList.toggle('on', !!night.active)
  set($('tapeTime'), clock((tape?.samples || 0) / RATE))
  const percent = Math.max(1, Math.round(night.opening * 100))
  set($('percent'), night.opening === 0 ? '已关严' : percent + '%')
  $('percent').style.color = night.opening ? 'var(--gold)' : ''
  $('level').style.width = night.opening * 100 + '%'
  set(
    $('quality'),
    !night.opening
      ? '隔着玻璃'
      : e.alert
        ? '正在靠近'
        : clarity(e, night.opening) >= 1
          ? '收音清晰'
          : '收音偏弱',
  )
  signal.clearRect(0, 0, 620, 84)
  notes.forEach((label, i) => {
    const captured = tape ? coverage(tape, i) : 0
    const current = i === e.part
    const ready = captured >= 1
    label.className = ready ? 'clear' : current ? 'active' : ''
    set(label, (ready ? '✓ ' : '') + NOTES[i])
    const cursor = (e.offset - CUTS[i]) / (CUTS[i + 1] - CUTS[i])
    for (let j = 0; j < 32; j++) {
      const f = j / 32
      const wave = (0.35 + 0.65 * Math.sin(12 * f + i * 20) ** 2) * Math.sin(f * Math.PI)
      const amplitude = f < captured ? 54 : current ? night.signal * 65 + 12 : 16
      const h = 4 + wave * amplitude
      signal.fillStyle = f < captured ? '#87dfba' : current && f < cursor ? '#f3be71' : '#5c7777'
      signal.fillRect(i * 210 + j * 6, 42 - h / 2, 4, h)
    }
  })
}

const deck = $('waveform').getContext('2d')
function choose(index) {
  bus.stop()
  selected = index
  const tape = night.tapes[index]
  set($('take'), '录音 ' + pad(index + 1) + ' / ' + pad(night.tapes.length))
  $('previous').disabled = index === 0
  $('next').disabled = index === night.tapes.length - 1
  const parts = NOTES.map(
    (note, i) =>
      note +
      (coverage(tape, i) === 1
        ? ' ✓'
        : !tape.heard[i]
          ? ' 缺失'
          : tape.clear[i] >= tape.heard[i] * 0.85
            ? ' 不全'
            : ' 不清'),
  )
  set($('assessment'), parts.join('　'))
  if (url) URL.revokeObjectURL(url)
  url = URL.createObjectURL(wav(tape))
  $('export').href = url
  $('export').download = 'night-01-take-' + pad(index + 1) + '.wav'
  bars = new Float32Array(144)
  let pos = 0
  for (const block of tape.blocks) {
    for (const s of block) {
      const i = Math.floor((pos++ * bars.length) / tape.samples)
      bars[i] = Math.max(bars[i], Math.abs(s))
    }
  }
  paintReplay()
}
function paintReplay() {
  if ($('deck').hidden) return
  const duration = night.tapes[selected].samples / RATE
  const seconds = bus.current ? bus.ctx.currentTime - bus.start : 0
  set($('elapsed'), clock(seconds) + ' / ' + clock(duration))
  icon('listen', bus.current ? 'pause' : 'play')
  $('listen').setAttribute('aria-label', bus.current ? '停止播放' : '播放录音')
  deck.clearRect(0, 0, 720, 110)
  bars.forEach((value, i) => {
    const h = Math.min(106, 5 + value * 192)
    deck.fillStyle = i / bars.length < seconds / duration ? '#efc183' : '#849d99'
    deck.fillRect(i * 5, 55 - h / 2, 3, h)
  })
}
$('previous').onclick = () => choose(selected - 1)
$('next').onclick = () => choose(selected + 1)
$('listen').onclick = () => (bus.current ? bus.stop() : bus.replay(night.tapes[selected]))
function finish() {
  clearInput()
  const failed = night.outcome === 'interrupted'
  const result = {
    complete: ['鸣声完整', '从第一声低鸣到最后的尾音，都留在了录音里。'],
    partial: ['残缺的鸣声', '你安全离开了林道。听听录音里，哪一段还藏在雨声中。'],
    empty: ['空白的磁带', '你安全离开了林道，却没有留下录音。下次听到鸣声时，按住空格。'],
    interrupted: ['记录中断', '它回头后贴近了侧窗。玻璃还没关严，你慌忙撤离，没能带回录音。'],
  }[night.outcome]
  set($('tag'), failed ? '第一夜　/　紧急撤离' : '第一夜　/　安全离开')
  set($('verdict'), result[0])
  set($('report'), result[1])
  const playable = !failed && night.tapes.length > 0
  show('deck', playable)
  if (playable) choose(bestIndex(night.tapes))
  change('result')
}

const rain = $('rain').getContext('2d')
const drops = Array.from({ length: 270 }, () => [Math.random(), Math.random(), Math.random()])
function rainfall(dt) {
  if (rain.canvas.width !== innerWidth || rain.canvas.height !== innerHeight) {
    rain.canvas.width = innerWidth
    rain.canvas.height = innerHeight
  }
  rain.clearRect(0, 0, innerWidth, innerHeight)
  rain.strokeStyle = '#c1eaff'
  for (const d of drops) {
    d[1] += dt * (0.3 + d[2] * 0.59)
    if (d[1] > 1.05) {
      d[1] = -0.05
      d[0] = Math.random()
    }
    const x = (d[0] * 1.12 - d[1] * 0.095) * innerWidth,
      y = d[1] * innerHeight
    rain.globalAlpha = 0.02 + 0.14 * d[2] ** 2
    rain.beginPath()
    rain.moveTo(x, y)
    rain.lineTo(x - 2 * d[2], y + 18 * d[2])
    rain.stroke()
  }
}
function frame(now) {
  const dt = Math.min(0.08, (now - last) / 1000)
  last = now
  if (view() === 'game') {
    if (!paused) {
      time += dt
      bus.pump(night, keys, mixer)
      draw(time, dt, night, look)
      updateHud()
      if (night.outcome) finish()
    }
  } else {
    rainfall(dt)
    if (view() === 'result') paintReplay()
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
