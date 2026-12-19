// Standalone walkthrough. All events are illustrative, held in memory only.
const $ = selector => document.querySelector(selector)
const tabs = [...document.querySelectorAll('nav button')]
const video = $('video')
function show(step) {
  video.pause()
  tabs.forEach((tab,i) => {
    if (i === step) tab.setAttribute('aria-current','step')
    else tab.removeAttribute('aria-current')
  })
  Array.from($('main').children).forEach((el,i) => el.hidden = Math.floor(i/2) !== step)
  $('#task').textContent = $('#cue').value.trim() || '正手回球落入深区'
  $('#note').textContent = step === 0 ? '比分按预设时间更新。' :
    '教学案例使用 AI 生成示意图与预设建议，无实时识别。'
  window.scrollTo(0,0)
}
tabs.forEach((tab,i) => tab.onclick = () => show(i))
document.querySelectorAll('[data-next]').forEach((btn,i) => btn.onclick = () => show(i+1))
$('#back').onclick = () => show(1)
function score() {
  $('#points').textContent = video.currentTime >= 4.8 ? 30 : video.currentTime >= 1.8 ? 15 : 0
}
video.ontimeupdate = video.onseeked = score
document.querySelectorAll('[data-time]').forEach(btn => btn.onclick = () => {
  video.pause()
  video.currentTime = Number(btn.dataset.time)
  score()
})

// Horizontal court, the opponent's baseline is on the right.
// As in src/game.js the deep target covers the final 22% of court length.
const deep = 50 + 900 * (1 - 0.22)
const hit = point => point && point.x >= deep && point.x <= 950 && point.y >= 50 && point.y <= 466
function court(content) {
  return `<svg viewBox="0 0 1000 516" aria-label="网球落点图">
    <rect width="1000" height="516" fill="#104776"/>
    <rect x="50" y="50" width="900" height="416" fill="#266caa"/>
    <rect x="${deep}" y="50" width="198" height="416" fill="#339f88"/>
    <path d="M50 50H950V466H50Z M50 102H950 M50 414H950 M258 102V414 M742 102V414 M258 258H742" fill="none" stroke="white" stroke-width="4"/>
    <path d="M500 22V494" stroke="#092d49" stroke-width="12"/>
    <path d="M500 22V494" stroke="white" stroke-width="3"/>
    ${content}</svg>`
}
$('.map').innerHTML = court('<path d="M58 366L638 172" stroke="#eaff38" stroke-width="7"/><circle cx="638" cy="172" r="16" fill="#eaff38"/>')
let balls = []
function update() {
  const n = balls.length
  const hits = balls.filter(hit).length
  $('#target').innerHTML = court(balls.map(p => p ?
    `<circle cx="${p.x}" cy="${p.y}" r="11" stroke="#123b64" stroke-width="3" fill="${hit(p)?'#eaff38':'white'}"/>` : '').join(''))
  $('#count').textContent = n + ' / 10'
  $('#hits').textContent = hits + ' 球'
  $('output').textContent = n ? Math.round(hits/n*100)+'%' : '—'
  $('#miss').disabled = n === 10
  $('#undo').disabled = !n
  $('#sample').disabled = !!n
  $('#feedback').textContent = n === 10 ? '本组完成。选一球回看，说明下一组要调整的动作。' : '还需记录 ' + (10-n) + ' 球。'
}
function record(point) {
  if (balls.length < 10) {
    balls.push(point)
    update()
  }
}
$('#target').onclick = e => {
  const r = $('#target').getBoundingClientRect()
  record({x:(e.clientX-r.left)/r.width*1000,y:(e.clientY-r.top)/r.height*516})
}
$('#miss').onclick = () => record(null)
$('#undo').onclick = () => { balls.pop(); update() }
$('#reset').onclick = () => { balls = []; update() }
$('#sample').onclick = () => {
  balls = [[824,158],[859,268],[660,203],[902,310],[780,235],[818,350],[715,316],[870,121],[697,382],[910,200]].map(([x,y])=>({x,y}))
  update()
}
show(0)
update()
