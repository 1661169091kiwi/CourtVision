import { score } from './game.js'
import { plane, call } from './vision.js'

// Infer origin only when the visible flight spans the net. Image positions
// above the court plane are evidence of direction, not metric 3D positions.
export function direction(path, q, b) {
  const H = plane(q)
  const samples = path.filter((p) => p.t < b.t - 0.09 && p.t > b.t - 1.25)
  if (samples.length < 4 || b.t - samples[0].t < 0.16) return
  if (
    samples.some(
      (p, i) =>
        i &&
        (p.t - samples[i - 1].t > 0.15 ||
          Math.hypot(p.x - samples[i - 1].x, p.y - samples[i - 1].y) > 0.17),
    )
  )
    return
  const y = H.inv(b.x, b.y + b.r)[1]
  const depths = samples.map((p) => H.inv(p.x, p.y + p.r)[1])
  if (y > 0.55 && depths.filter((v) => v < 0.44).length >= 3) return 'far'
  if (y < 0.45 && depths.filter((v) => v > 0.56).length >= 3) return 'near'
}
export function nearSide(s, g = score(s)) {
  const changes =
    s.sport === 'tennis'
      ? Math.ceil((g.games[0] + g.games[1]) / 2) + (g.tie ? Math.floor((g.p[0] + g.p[1]) / 6) : 0)
      : 0
  return ((s.near ?? 0) + changes) % 2
}
export function decide(s, e, rally) {
  const g = score(s)
  if (g.done || !s.locked || s.end) return
  // A ball clearly inside the court is enough to mark a bounce. Only a
  // confirmed direction may change the score. Missing the start of a rally
  // makes a service-box fault ambiguous, so leave it for the player.
  if (!e.origin) return call(e.pos, s) === '界内' ? { text: '界内 · 落点', live: true } : undefined
  const near = nearSide(s, g),
    hitter = e.origin === 'near' ? near : 1 - near
  const serve = !rally && hitter === g.server
  const [x, y] = e.pos
  let status = call(e.pos, s)
  if (serve && status === '界内') {
    // Only apply service depth here. The diagonal may be unknown in doubles.
    const depth = e.origin === 'near' ? y : 1 - y
    const edge = s.sport === 'tennis' ? depth - 5.485 / 23.77 : 15 / 44 - depth
    if (Math.abs(edge) < 0.04 || Math.abs(x - 0.5) < 0.035) status = '待确认'
    else if (edge < 0) status = '待确认'
  }
  if (status === '待确认') return
  if (status === '界内') return { text: '界内 · 落点', live: true }
  if (serve && s.sport === 'tennis')
    return { type: 'fault', text: g.second ? '双误 · 鹰眼' : '一发失误 · 鹰眼' }
  return { winner: 1 - hitter, text: '出界 · 鹰眼' }
}
