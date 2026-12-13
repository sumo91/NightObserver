import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Night, FPS, WINDOW_SECONDS, CALLS, complete, encounter, coverage } from '../src/night.js'
import { Soundscape, wav, samples, RATE } from '../src/sound.js'

const silence = { render: () => new Float32Array(1), level: 0 }
const planned = (ranges, t) => ranges.some(([a, b]) => t >= a && t < b)
function play({ down = [], up = [], record = [], until = 34, mixer = silence }) {
  const game = new Night()
  for (let i = 0; i < until * FPS && !game.outcome; i++) {
    const t = i / FPS
    game.tick({ down: planned(down, t), up: planned(up, t), record: planned(record, t) }, mixer)
  }
  return game
}
const first = { down: [[0, 1.8]], up: [[8.88, 11.6]], record: [[3.3, 9.05]] }
const second = {
  down: [...first.down, [19, 19.95]],
  up: [...first.up, [27.5, 28.8]],
  record: [...first.record, [20.45, 27.5]],
}

test('an untouched night waits for the player and does not start the danger clock', () => {
  const game = play({})
  assert.equal(game.time, 0)
  assert.equal(game.canLeave, false)
  assert.equal(game.outcome, null)
})
test('glass holds a partial position and needs proportional time to return', () => {
  const game = play({ down: [[0, WINDOW_SECONDS / 2]], until: 5 })
  assert.ok(Math.abs(game.opening - 0.5) < 1e-6)
  for (let i = 0; i < (WINDOW_SECONDS * FPS) / 2 - 1; i++) game.tick({ down: false, up: true }, silence)
  assert.ok(game.opening > 0)
  game.tick({ down: false, up: true }, silence)
  assert.equal(game.opening, 0)
})
test('the safe partial route does not require a second opening', () => {
  const game = play({ ...first, until: 15.2 })
  assert.ok(game.canLeave)
  game.leave()
  assert.equal(game.outcome, 'partial')
  assert.deepEqual(
    [0, 1, 2].map((i) => coverage(game.best, i)),
    [1, 1, 0],
  )
  assert.equal(play(first).outcome, 'partial')
})
test('the same first take and one narrower reopening allow a whole call', () => {
  const game = play(second)
  assert.equal(game.outcome, 'complete')
  assert.equal(game.tapes.length, 2)
  assert.equal(complete(game.tapes[0]), false)
  assert.equal(game.tapes[1], game.best)
})
test('releasing with half a second of tail left is not a complete recording', () => {
  assert.equal(play({ ...second, record: [...first.record, [20.45, 27]] }).outcome, 'partial')
})
test('continuous recording does not splice calls, and does not split takes on its own', () => {
  const game = play({ down: [...first.down, [24.5, 25.4]], up: second.up, record: [[2, 28]] })
  assert.equal(game.outcome, 'partial')
  assert.equal(game.tapes.length, 1)
  assert.equal(game.best.samples, 26 * FPS)
})
test('a warning precedes each hazard and holding the window open fails', () => {
  for (const call of CALLS) {
    assert.ok(encounter(call.turn).alert)
    assert.ok(call.contact - call.turn > WINDOW_SECONDS)
  }
  assert.equal(play({ down: [[0, 12]], record: [[1, 13]] }).outcome, 'interrupted')
  assert.equal(play({ down: [[0, 4]], up: [[9.8, 12.8]] }).outcome, 'interrupted')
  assert.equal(play({ down: [[0, 4]], up: [[8.8, 11.8]] }).outcome, 'empty')
  assert.equal(play({ ...first, down: [...first.down, [12.5, 13.1]] }).outcome, 'interrupted')
  assert.equal(play({ ...second, up: first.up }).outcome, 'interrupted')
})
test('the recorded PCM varies by opening, stops at key-up and survives a WAV round trip', async () => {
  const take = (params) => play({ ...first, ...params, until: 11, mixer: new Soundscape() }).best
  const full = take({}),
    early = take({ record: [[3.3, 7.15]] }),
    narrow = take({ down: [[0, 0.55]] })
  const pcm = samples(full),
    short = samples(early),
    filtered = samples(narrow)
  assert.equal(pcm.length, 5.75 * RATE)
  assert.equal(short.length, 3.85 * RATE)
  assert.deepEqual(short, pcm.subarray(0, short.length))
  assert.equal(pcm.length, filtered.length)
  const power = (data) => data.subarray(RATE, 3 * RATE).reduce((sum, v) => sum + v * v, 0)
  assert.ok(power(pcm) > power(filtered) * 1.6)
  const bytes = new DataView(await wav(full).arrayBuffer())
  assert.equal(bytes.getUint32(24, true), RATE)
  assert.equal(bytes.getUint32(40, true), pcm.length * 2)
  for (let i = 0; i < pcm.length; i += 71) {
    assert.ok(Math.abs(bytes.getInt16(44 + 2 * i, true) / 32767 - pcm[i]) < 1 / 32767)
  }
})
