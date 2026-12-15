import test from 'node:test'
import assert from 'node:assert/strict'
import { score, target } from '../src/game.js'
import { bounce, valid, plane, defaults, call, angle } from '../src/vision.js'
import { nearSide, direction, decide } from '../src/hawk.js'
const game = (points, sport = 'tennis', extra = {}) => ({
  sport,
  events: Array.from(points, (c) => (c === 'F' ? { type: 'fault' } : { winner: Number(c) })),
  ...extra,
})
test('first fault and double fault, undo', () => {
  const s = game('FF')
  assert.deepEqual(score(s).display, [0, 15])
  s.events.pop()
  assert.equal(score(s).second, true)
})
test('deuce, advantage and change ends', () => {
  assert.deepEqual(score(game('000111')).display, ['40', '40'])
  assert.deepEqual(score(game('0001111')).display, ['—', 'AD'])
  const s = game('00011111')
  assert.equal(nearSide(s), 1)
  assert.deepEqual(score(s).games, [0, 1])
})
test('tie-break and first to 7 by two', () => {
  const seq = '00001111'.repeat(6)
  assert.equal(score(game(seq)).tie, true)
  assert.equal(score(game(seq + '0')).server, 1)
  assert.equal(score(game(seq + '0000001111110')).done, false)
  assert.equal(score(game(seq + '00000011111100')).champ, 0)
})
test('pickleball doubles starts with the second server', () => {
  const pickle = (p) => score(game(p, 'pickle', { double: true }))
  assert.equal(pickle('').no, 2)
  assert.equal(pickle('1').server, 1)
  assert.equal(pickle('10').no, 2)
  assert.deepEqual(pickle('101').p, [0, 1])
  assert.equal(pickle('100').server, 0)
  assert.equal(pickle('0'.repeat(11)).done, true)
})
test('rally scoring', () => assert.deepEqual(score(game('110', 'pickle', { mode: 'rally' })).p, [1, 2]))
test('tennis and pickleball targets differ', () => {
  assert(!target({ sport: 'tennis', zone: 'serve' }, 0.94, 0.32))
  assert(target({ sport: 'pickle', zone: 'serve' }, 0.94, 0.32))
})
test('court transform and decision margin', () => {
  const q = defaults(),
    H = plane(q)
  assert(valid(q))
  assert(!valid([q[0], q[0], q[2], q[3]]))
  for (const [x, y] of [
    [0.2, 0.7],
    [0.4, 0.5],
    [0.94, 1.1],
  ])
    assert(Math.hypot(...H.inv(...H.at(x, y)).map((v, i) => v - [x, y][i])) < 1e-6)
  assert.equal(call([0.125, 0.44], game('')), '待确认')
  assert.equal(call([0.07, 0.44], game('')), '界外')
  assert.equal(call([0.07, 0.44], game('', 'pickle')), '界内')
})
test('direction and bounce at several frame rates', () => {
  for (const fps of [24, 30, 60, 90]) {
    const path = Array.from({ length: fps + 1 }, (_, i) => ({
      x: 0.6,
      y: 0.79 - 0.62 * Math.abs(0.93 - i / fps),
      t: i / fps,
      r: 0.01,
    }))
    const b = bounce(path)
    assert(b)
    assert.equal(direction(path, defaults(), b), 'far')
    assert.equal(direction(path.slice(-3), defaults(), b), undefined)
  }
})
test('live calls require calibration and direction, service and rally are different', () => {
  const s = game(''),
    e = { pos: [0.96, 0.15], origin: 'near' }
  assert.equal(decide(s, e, false), undefined)
  s.locked = true
  assert.equal(decide(s, e, false).type, 'fault')
  assert.equal(decide(s, e, true).winner, 1)
  assert.equal(decide(s, { pos: e.pos }, true), undefined)
  assert.equal(decide(s, { ...e, pos: [0.14, 0.2] }, true), undefined)
  assert.equal(decide(s, { ...e, pos: [0.6, 0.4] }, false).live, true)
})
test('an uncertain serve or unknown flight cannot award a point', () => {
  const s = game('F', 'tennis', { locked: true })
  const e = { pos: [0.35, 0.1], origin: 'near' }
  assert.equal(decide(s, e, false), undefined)
  assert.equal(decide(s, e, true).live, true)
  assert.deepEqual(decide(s, { pos: e.pos }, false), { text: '界内 · 落点', live: true })
  assert.equal(decide(s, { pos: [0.95, 0.1] }, false), undefined)
  assert.equal(decide(s, { ...e, pos: [0.95, 0.1] }, false).type, 'fault')
})
test('joint angle', () => assert.equal(angle([1, 0], [0, 0], [0, 1]), 90))
