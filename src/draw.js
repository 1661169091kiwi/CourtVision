import { plane, lines, defaults } from './vision.js'
export function drawCourt(ctx, s, q, adjust = false) {
  const { width: w, height: h } = ctx.canvas
  const H = plane(q),
    pt = (x, y) => {
      const [i, j] = H.at(x, y)
      return [i * w, j * h]
    }
  ctx.save()
  if (s.type === 'train') {
    const serve = s.zone === 'serve',
      ten = s.sport === 'tennis'
    let [l, r, t, b] = serve
      ? [0.5, ten ? 0.875 : 1, ten ? 5.485 / 23.77 : 0, ten ? 0.5 : 15 / 44]
      : [s.zone === 'right' ? 0.5 : 0, s.zone === 'left' ? 0.5 : 1, 0, s.zone === 'deep' ? 0.22 : 0.5]
    ctx.fillStyle = '#d4ff3490'
    ctx.beginPath()
    for (const p of [
      [l, t],
      [l, b],
      [r, b],
      [r, t],
    ])
      ctx.lineTo(...pt(...p))
    ctx.fill()
  }
  ctx.lineWidth = w / 430
  ctx.strokeStyle = adjust ? '#b8ff2c' : '#ffffffdf'
  for (const [a, b, c, d] of lines(s.sport)) {
    ctx.beginPath()
    ctx.moveTo(...pt(a, b))
    ctx.lineTo(...pt(c, d))
    ctx.stroke()
  }
  if (adjust)
    for (const [x, y] of q) {
      ctx.fillStyle = '#007aff'
      ctx.strokeStyle = 'white'
      ctx.lineWidth = w / 250
      ctx.beginPath()
      ctx.arc(x * w, y * h, w / 58, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
  ctx.restore()
}
export function court(ctx, s, demo, t) {
  const { width: w, height: h } = ctx.canvas,
    q = demo ? defaults() : s.q
  ctx.fillStyle = '#153f63'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#266caa'
  ctx.beginPath()
  for (const [x, y] of q) ctx.lineTo(x * w, y * h)
  ctx.fill()
  drawCourt(ctx, { ...s, type: 'match' }, q)
  if (demo) {
    const k = t % 3,
      i = Math.floor(t / 3) % 3
    const x = [0.36, 0.62, 0.97][i] + (k - 1.5) * 0.09
    const y =
      i === 1 && k < 1.5
        ? 0.24 - 0.55 * (1.5 - k) + 0.97 * (1.5 - k) ** 2
        : [s.sport === 'pickle' ? 0.61 : 0.5, 0.24, 0.72][i] - 0.23 * (k - 1.5) ** 2 - 0.19 * Math.abs(k - 1.5)
    ctx.fillStyle = '#e2ff22'
    ctx.beginPath()
    ctx.arc(x * w, y * h, w * 0.009, 0, Math.PI * 2)
    ctx.fill()
  }
}
export function overlays(ctx, q, people, path) {
  const w = ctx.canvas.width,
    h = ctx.canvas.height
  ctx.save()
  ctx.lineWidth = w / 210
  ctx.lineCap = 'round'
  if (path.length) {
    ctx.strokeStyle = '#dbff34'
    ctx.beginPath()
    for (const p of path) ctx.lineTo(p.x * w, p.y * h)
    ctx.stroke()
    const p = path.at(-1)
    ctx.beginPath()
    ctx.arc(p.x * w, p.y * h, w * 0.017, 0, Math.PI * 2)
    ctx.stroke()
  }
  for (const { pts } of people) {
    ctx.strokeStyle = '#59faff'
    ctx.fillStyle = '#fcff48'
    for (const [i, j] of [
      [5, 6],
      [5, 7],
      [7, 9],
      [6, 8],
      [8, 10],
      [5, 11],
      [6, 12],
      [11, 12],
      [11, 13],
      [13, 15],
      [12, 14],
      [14, 16],
    ]) {
      if (!pts[i] || !pts[j]) continue
      ctx.beginPath()
      ctx.moveTo(pts[i][0] * w, pts[i][1] * h)
      ctx.lineTo(pts[j][0] * w, pts[j][1] * h)
      ctx.stroke()
    }
    for (const p of pts.slice(5))
      if (p) {
        ctx.beginPath()
        ctx.arc(p[0] * w, p[1] * h, w / 180, 0, 7)
        ctx.fill()
      }
  }
  ctx.restore()
}
export function map(canvas, s, heat, who = 'all') {
  const ctx = canvas.getContext('2d'),
    w = canvas.width,
    h = canvas.height
  ctx.fillStyle = '#104778'
  ctx.fillRect(0, 0, w, h)
  const q = [
      [0.1, 0.86],
      [0.1, 0.14],
      [0.9, 0.14],
      [0.9, 0.86],
    ],
    H = plane(q)
  ctx.fillStyle = '#2276c7'
  ctx.fillRect(0.1 * w, 0.14 * h, 0.8 * w, 0.72 * h)
  drawCourt(ctx, s, q)
  const pts = heat
    ? s.poses.flatMap((p) => p.feet).filter((p) => who === 'all' || p[1] > 0.5 === (who === 'near'))
    : s.events.map((e) => e.pos).filter(Boolean)
  for (const p of pts) {
    const [x, y] = H.at(...p),
      X = Math.min(w - 7, Math.max(7, x * w)),
      Y = Math.min(h - 7, Math.max(7, y * h))
    if (heat) {
      const g = ctx.createRadialGradient(X, Y, 0, X, Y, 40)
      g.addColorStop(0, 'rgba(255,210,24,.36)')
      g.addColorStop(1, 'rgba(255,90,0,0)')
      ctx.fillStyle = g
      ctx.fillRect(X - 40, Y - 40, 80, 80)
    } else {
      ctx.beginPath()
      ctx.arc(X, Y, 7, 0, 7)
      ctx.fillStyle = '#e5ff35'
      ctx.fill()
      ctx.strokeStyle = '#102641'
      ctx.stroke()
    }
  }
  return pts.length
}
