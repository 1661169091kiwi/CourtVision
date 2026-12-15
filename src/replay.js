import { score } from './game.js'
import { decide } from './hawk.js'

// Live events share a match clock. Imported files start at zero.
export function matchTime(s, second) {
  return (s.videoStart ?? 0) + Math.min(second, s.duration ?? Infinity)
}

export function fileTime(s, event) {
  return event.t - (s.videoStart ?? 0)
}

export function inRecording(s, event) {
  const t = fileTime(s, event)
  return t >= 0 && t <= (s.duration ?? Infinity)
}

// Upper bound includes every event exactly on the current frame.
export function countAt(events, t) {
  let lo = 0, hi = events.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (events[mid].t <= t + 1e-6) lo = mid + 1
    else hi = mid
  }
  return lo
}

export function scoreAt(s, second) {
  const n = countAt(s.events, matchTime(s, second))
  return score({ ...s, events: s.events.slice(0, n) })
}

export function replayDecision(s, e) {
  if (s.type !== 'video' || s.end || !s.locked) return
  // Replaying a rally must not recreate points, including those manually removed.
  if (s.ignored?.some(t => Math.abs(e.t - t) < 0.55)) return
  const prior = s.events.slice(0, countAt(s.events, e.t))
  const last = prior.findLast(p => p.live || p.winner != null || p.type === 'fault')
  const result = decide({ ...s, events: prior }, e, !!last?.live && e.t - last.t < 5)
  if (!result) return
  for (const p of s.events) {
    const diff = Math.abs(p.t - e.t)
    if (diff < 0.55 && (p.pos || p.auto)) return
    if (diff < 0.95 && (p.winner != null || p.type === 'fault')) return
  }
  return result
}
