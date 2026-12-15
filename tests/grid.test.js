import test from 'node:test'
import assert from 'node:assert/strict'
import { refine, trajectory, GridTracker } from '../src/grid.js'
import { bounce } from '../src/vision.js'

test('a sudden racket reversal after the apparent contact is not a bounce', () => {
  const path = [[435,329],[431,332],[422,340],[415,348],[410,353],
    [402,364],[394,377],[390,384],[393,364],[398,341],[401,328]]
    .map(([x,y],i) => ({ t:i/30, x:x/960, y:y/540, r:0 }))
  for (let i = 5; i <= path.length; i++) assert.equal(bounce(path.slice(0, i)), undefined)
})

test('a missing ball takes priority over a newer empty window', () => {
  const samples = Array.from({ length: 10 }, (_, i) => ({ t:i/30, data:'frame' }))
  const grid = Object.create(GridTracker.prototype)
  grid.frames = samples.slice(2)
  grid.recovery = samples.slice(0, 5)
  grid.lastSent = .01
  let chosen
  grid.submit = group => { chosen = group }
  grid.send()
  assert.deepEqual(chosen, samples.slice(0, 5))
  assert.equal(grid.recovery, null)
})

test('weak isolated predictions cannot override the fallback', () => {
  const times = [0, .03, .06, .09, .12]
  const samples = times.map(t => ({ t, p: { t, x: .1, y: .1 } }))
  const points = [[.4,.8,.8], [.1,.7,.7], [.9,.3,.5], [.4,.31,.51], [.99,NaN,.4]]
  assert.equal(refine(samples, times, points), 2)
  assert.equal(samples[0].p.x, .1)
  assert.equal(samples[4].p.x, .1)
  assert.deepEqual(trajectory(samples, 3).map(p => p.t), [.06, .09])
})

test('trajectory breaks across a lost flight', () => {
  const samples = [1, 1.03, 1.5, 1.53].map(t => ({ t, p: { t, x: .4, y: .2 } }))
  assert.deepEqual(trajectory(samples, 3).map(p => p.t), [1.5, 1.53])
})

test('one batch in flight, late responses ignored after a reset, slow engine falls back', () => {
  globalThis.window = {}
  globalThis.document = { createElement: () => ({ getContext: () => ({}) }) }
  const submitted = [], received = []
  const bridge = { submit: id => submitted.push(id) }
  const grid = new GridTracker(bridge, ts => received.push(ts))
  function send(t) {
    grid.frames = Array.from({length: 5}, (_, i) => ({ t: t + i * .03, data: 'example' }))
    grid.send()
  }
  const points = Array(5).fill([.99, .4, .5])
  try {
    send(1)
    send(3)
    assert.equal(submitted.length, 1)
    grid.result(-1, points, 'CPU')
    assert.equal(received.length, 0)
    grid.result(submitted[0], points, 'CPU')
    assert.equal(submitted.length, 2)
    assert.equal(received.length, 1)
    for (let i = 1; i <= 2; i++) {
      grid.active.start -= 1000
      grid.result(submitted[i], points, 'CPU')
      send(3 + i * 2)
    }
    assert.equal(received.length, 1)
    assert.equal(grid.label, '基础追踪')
    assert.equal(window.courtGridResult, undefined)
    grid.result(submitted[2], points, 'CPU')
    assert.equal(received.length, 1)
  } finally {
    grid.stop()
    delete globalThis.window
    delete globalThis.document
  }
})
