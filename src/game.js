export const sportName = { tennis: '网球', pickle: '匹克球' }
export const other = (i) => 1 - i
export function score(s) {
  const tennis = s.sport === 'tennis',
    double = s.double && s.mode !== 'rally'
  const g = {
    games: [0, 0],
    p: [0, 0],
    wins: [0, 0],
    server: s.first || 0,
    no: double ? 2 : 1,
    second: false,
    done: false,
    tie: false,
  }
  for (const e of s.events) {
    if (g.done) break
    if (e.type === 'fault' && tennis && !g.second) {
      g.second = true
      continue
    }
    if (e.winner == null && e.type !== 'fault') continue
    const w = e.type === 'fault' ? other(g.server) : e.winner,
      l = other(w)
    g.wins[w]++
    g.second = false
    if (tennis) {
      g.p[w]++
      if (g.tie && (g.p[w] + g.p[l]) % 2 === 1) g.server = other(g.server)
      if (g.p[w] >= (g.tie ? 7 : 4) && g.p[w] - g.p[l] >= 2) {
        g.games[w]++
        if (g.tie || (g.games[w] >= 6 && g.games[w] - g.games[l] >= 2)) {
          g.done = true
          g.champ = w
        }
        g.tie = g.games[0] === 6 && g.games[1] === 6
        g.p = [0, 0]
        g.server = other(g.server)
      }
    } else {
      if (w === g.server || s.mode === 'rally') g.p[w]++
      if (w !== g.server) {
        if (double && g.no === 1) g.no = 2
        else {
          g.no = 1
          g.server = w
        }
      }
      if (g.p[w] >= 11 && g.p[w] - g.p[l] >= 2) {
        g.done = true
        g.champ = w
      }
    }
  }
  g.display = g.p.map((v, i) =>
    !tennis || g.tie
      ? v
      : Math.min(...g.p) >= 3
        ? v === g.p[other(i)]
          ? '40'
          : v > g.p[other(i)]
            ? 'AD'
            : '—'
        : [0, 15, 30, 40][v],
  )
  return g
}
export function label(s) {
  const g = score(s)
  return s.type === 'train'
    ? s.events.filter((e) => e.hit).length + ' / ' + s.events.length
    : s.type === 'video' && !s.events.some(e => e.winner != null || e.type === 'fault')
      ? s.events.length + ' 个标记'
      : s.sport === 'tennis'
        ? g.games.join(' : ') + ' 局 · ' + g.display.join(' : ')
        : g.display.join(' : ')
}
export function target(s, x, y) {
  if (x < 0 || x > 1 || y < 0 || y > 0.5) return false
  if (s.zone === 'serve')
    return x >= 0.5 && (s.sport === 'tennis' ? x <= 0.875 && y >= 5.485 / 23.77 : y < 15 / 44)
  return s.zone === 'deep' ? y <= 0.22 : s.zone === 'left' ? x <= 0.5 : x >= 0.5
}
export function actionAdvice(s) {
  const n = s.events.length,
    points = s.events.filter((e) => e.pos),
    tips = []
  if (s.type === 'train' && n) {
    const hits = s.events.filter((e) => e.hit).length
    tips.push(
      '本组命中 ' +
        hits +
        ' / ' +
        n +
        '（' +
        Math.round((hits / n) * 100) +
        '%）。' +
        (hits / n >= 0.8
          ? '下一组试着左右交替，保持目前的命中率。'
          : '下一组先降低挥拍速度，连续命中 3 球后再加速。'),
    )
  }
  if (points.length) {
    const out = points.filter((e) => Math.abs(e.pos[0] - 0.5) > 0.5)
    const deep = points.filter((e) => e.pos[1] < 0 || e.pos[1] > 1)
    tips.push(
      points.length +
        ' 个落点中，横向出界 ' +
        out.length +
        ' 次，越过底线 ' +
        deep.length +
        ' 次。' +
        (out.length > deep.length
          ? '试着将瞄准点向场内移半米。'
          : deep.length
            ? '先缩短目标深度，用 10 球检查落点变化。'
            : '可以缩小目标区，再做一组落点控制练习。'),
    )
  }
  const p = s.poses || []
  if (p.length) {
    const knees = p
      .map((x) => x.knee)
      .filter(Boolean)
      .sort((a, b) => a - b)
    if (knees.length > 2) {
      const k = Math.round(knees[Math.floor(knees.length / 2)])
      tips.push(
        '主画面选手可见帧的膝角中位数约 ' +
          k +
          '°。' +
          (k > 155 ? '回看接球准备阶段，检查是否有提前屈膝。' : '对照示范，观察屈膝和蹬伸时机。') +
          ' 角度为画面估算。',
      )
    }
  }
  if (s.type === 'match' && n) {
    const g = score(s)
    tips.push(
      '双方赢下的回合数为 ' +
        g.wins.join(' 比 ') +
        '。' +
        (s.events.some((e) => e.type === 'fault')
          ? '回看发球失误片段，练习第二发的稳定性。'
          : '选取一段失分录像，观察回球后能否及时回位。'),
    )
  }
  return tips
}
