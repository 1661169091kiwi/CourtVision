import test from 'node:test'
import assert from 'node:assert/strict'
import { countAt, scoreAt, inRecording, fileTime, replayDecision } from '../src/replay.js'

test('recording uses the score at its start and never counts later events', () => {
  const s = {
    sport: 'tennis', videoStart: 15, duration: 6,
    events: [{t:1,winner:0}, {t:3,winner:1}, {t:6,winner:0}, {t:18,winner:1}, {t:22,winner:0}],
  }
  assert.deepEqual(scoreAt(s, 0).display, [30,15])
  assert.deepEqual(scoreAt(s, 3).display, [30,30])
  assert.deepEqual(scoreAt(s, 9).display, [30,30])
  assert.deepEqual(scoreAt(s, 2.99).display, [30,15])
  assert.deepEqual(s.events.filter(e => inRecording(s,e)).map(e => fileTime(s,e)), [3])
})

test('replay recalculates games, service and faults after earlier corrections', () => {
  const s = {sport:'tennis', events:[1,2,3,4].map(t=>({t,winner:0}))}
  s.events.push({t:5,type:'fault'}, {t:6,type:'fault'})
  assert.equal(scoreAt(s, 4).server,1)
  assert.equal(scoreAt(s, 5).second,true)
  assert.deepEqual(scoreAt(s, 6).display,[15,0])
  s.events[0].winner = 1
  assert.deepEqual(scoreAt(s, 4).games,[0,0])
  assert.deepEqual(scoreAt(s, 6).display,[40,30])
})

test('pickleball rally and side-out rules at equal timestamps', () => {
  const s = {sport:'pickle',events:[{t:2,winner:1},{t:2,winner:1}]}
  assert.equal(countAt(s.events,2),2)
  assert.equal(scoreAt(s,1).server,0)
  assert.equal(scoreAt(s,2).server,1)
  assert.deepEqual(scoreAt(s,2).display,[0,1])
  s.mode = 'rally'
  assert.deepEqual(scoreAt(s,2).display,[0,2])
})

test('replay hawk uses past events only, respects overrides and never writes recorded matches', () => {
  const s = {type:'video',locked:true,sport:'tennis',events:[{t:7,winner:1}]}
  const e = {t:3,pos:[0.98,0.1],origin:'near'}
  assert.equal(replayDecision(s,e).type,'fault')
  s.events.unshift({t:1,live:true})
  assert.equal(replayDecision(s,e).winner,1)
  s.events.splice(1,0,{t:3.1,winner:0})
  assert.equal(replayDecision(s,e),undefined)
  s.events.splice(1,1)
  assert.equal(replayDecision({...s,ignored:[3]},e),undefined)
  assert.equal(replayDecision({...s,type:'match'},e),undefined)
  assert.equal(replayDecision({...s,end:1234},e),undefined)
})
