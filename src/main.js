import {
  $,
  btn,
  box,
  clock,
  date,
  dialog,
  esc,
  field,
  icon,
  modal,
  select,
  store,
  toast,
  csv,
} from './ui.js'
import { score, sportName, label, target, actionAdvice } from './game.js'
import { defaults, call } from './vision.js'
import { map } from './draw.js'
import { nearSide, decide } from './hawk.js'
import { join, host } from './pair.js'
import { Stage } from './stage.js'
import { countAt, matchTime, fileTime, inRecording, scoreAt, replayDecision } from './replay.js'

const tabs = {
  home: ['House', '首页'],
  match: ['ScanLine', '比赛'],
  train: ['Target', '训练'],
  review: ['ChartNoAxesCombined', '复盘'],
  class: ['GraduationCap', '教学'],
}
const zones = { deep: '底线深区', left: '左半场', right: '右半场', serve: '右侧发球区' }
const app = $('#app'),
  nav = $('nav'),
  read = (k, f) => JSON.parse(localStorage[k] || 'null') ?? f
let sport = localStorage.sport || 'tennis',
  page = 'home',
  history = [],
  classes = read('classes', []),
  group = 0,
  session,
  stage,
  upload,
  queue = [],
  filter = 'all',
  search = '',
  pending,
  remote
const native = window.CourtAndroid
const web = !native && location.protocol !== 'court:'
let config = read('matchConfig', { names: ['选手 A', '选手 B'], first: 0, double: false, mode: 'side' })
const serial = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
const sportIcon = (k) =>
  k === 'tennis'
    ? '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9.5"/><path d="M3 10Q13 13 11 3M21 14Q11 11 13 21"/></svg>'
    : '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
      [
        [12, 6],
        [6.6, 10],
        [17.4, 10],
        [12, 12],
        [8.8, 17],
        [15.2, 17],
      ]
        .map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="1.55"/>')
        .join('') +
      '</svg>'
const section = (t, content, more = '') =>
  '<section class="gl-card padded"><div class="row"><h2>' +
  t +
  '</h2>' +
  more +
  '</div>' +
  content +
  '</section>'
const pills = (options, on, a) =>
  '<div class="segments">' +
  Object.entries(options)
    .map(
      ([k, n]) =>
        '<button class="gl-btn ' +
        (k === on ? 'is-on' : 'gl-btn-ghost') +
        '" data-a="' +
        a +
        ':' +
        k +
        '">' +
        n +
        '</button>',
    )
    .join('') +
  '</div>'
const switcher = () =>
  pills({ tennis: sportIcon('tennis') + '网球', pickle: sportIcon('pickle') + '匹克球' }, sport, 'sport')
const title = (s) =>
  s.title ||
  (s.type === 'match' ? s.names.join('  vs  ') : s.type === 'train' ? zones[s.zone] + '训练' : '录像分析')
const rules = () =>
  [
    config.double ? '双打' : '单打',
    sport === 'tennis'
      ? '一盘制 · 6 平抢七'
      : (config.mode === 'side' ? '发球得分' : '每球得分') + ' · 11 分制',
  ].join(' · ')
const quick = (a, i, t, sub) =>
  '<button class="gl-card quick" data-a="' +
  a +
  '"><span class="tile">' +
  icon(i, 29) +
  '</span><span><b>' +
  t +
  '</b><small>' +
  sub +
  '</small></span>' +
  icon('ChevronRight', 17) +
  '</button>'
function rows(list) {
  return list
    .map(
      (s) =>
        '<button data-a="open:' +
        s.id +
        '" class="entry"><span class="tile">' +
        icon(s.type === 'match' ? 'Trophy' : s.type === 'train' ? 'Target' : 'Film', 22) +
        '</span><span class="grow"><b>' +
        esc(title(s)) +
        '</b><small>' +
        date(s.date) +
        ' · ' +
        sportName[s.sport] +
        ' · ' +
        (s.end ? '已结束' : '进行中') +
        '</small></span><b>' +
        label(s) +
        '</b>' +
        icon('ChevronRight', 16) +
        '</button>',
    )
    .join('')
}
const sample = () =>
  '<button class="entry" data-a="demo"><span class="thumb ' +
  sport +
  '">' +
  icon('Play', 20) +
  '</span><span class="grow"><b>鹰眼追踪体验</b><small>模拟球场 · 试试自动标定与判线</small></span>' +
  icon('ChevronRight') +
  '</button>'
function week() {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
  const items = history.filter((s) => s.date >= start && s.sport === sport)
  const bins = Array(7).fill(0)
  for (const s of items) bins[(new Date(s.date).getDay() + 6) % 7]++
  const duration = items.reduce((a, b) => a + (b.elapsed || 0), 0)
  return section(
    '本周运动',
    '<div class="weekly"><div><strong>' +
      items.length +
      '</strong> 次　<strong>' +
      Math.floor(duration / 60) +
      '</strong> 分钟<small>' +
      items.reduce((a, b) => a + b.events.filter((e) => e.pos).length, 0) +
      ' 个落点 · ' +
      items.filter((s) => s.type === 'match').length +
      ' 场比赛</small></div><div class="bars">' +
      bins
        .map(
          (n, i) =>
            '<div title="' +
            n +
            ' 次"><i style="height:' +
            (n ? Math.round((48 * n) / Math.max(...bins)) : 4) +
            'px" class="' +
            (n ? 'active' : '') +
            '"></i>' +
            '一二三四五六日'[i] +
            '</div>',
        )
        .join('') +
      '</div></div>',
    icon('Activity', 22),
  )
}
function hero() {
  return `<section class="hero gl-card ${sport}"><div><h1>${sportName[sport]}比赛</h1><p>${rules()}</p>
 <div class="actions"><button class="gl-btn go" data-a="start">${icon('Play', 18)}开始比赛</button><button class="gl-btn tune" data-a="setup">${icon('SlidersHorizontal', 17)}比赛设置</button></div></div></section>`
}
function home() {
  return (
    hero() +
    '<div class="quickgrid">' +
    quick('train', 'Target', '定点训练', '目标区与命中率') +
    quick('import', 'Clapperboard', '导入录像', '鹰眼复盘与动作分析') +
    quick('demo', 'ScanLine', '模拟练习', '体验判线流程') +
    quick('class', 'GraduationCap', '教学管理', '班级与考核') +
    '</div><div class="columns">' +
    section(
      '最近记录',
      rows(history.filter((s) => s.sport === sport).slice(0, 3)) ||
        '<div class="empty">' +
          icon('History', 30) +
          '<span>还没有' +
          sportName[sport] +
          '记录</span><small>完成比赛或训练后，在这里继续复盘</small></div>',
      btn('review', '全部记录' + icon('ChevronRight', 15), '', 'ghost'),
    ) +
    week() +
    '</div>'
  )
}
function training() {
  return (
    '<div class="heading"><h1>定点训练</h1><small>选择目标区，记录每一次落点</small></div><div class="zones">' +
    Object.entries(zones)
      .map(
        ([id, t]) =>
          '<button class="gl-card" data-a="zone:' +
          id +
          '"><canvas id="' +
          id +
          '" width="520" height="275"></canvas><div class="row"><b>' +
          t +
          '</b>' +
          icon('ArrowUpRight') +
          '</div></button>',
      )
      .join('') +
    '</div>' +
    section(
      '训练记录',
      rows(history.filter((s) => s.type === 'train' && s.sport === sport).slice(0, 6)) ||
        '<p>选择上方区域，开始第一组练习。</p>',
    )
  )
}
function reviewRows() {
  const list = history.filter(
    (s) =>
      (filter === 'all' || s.type === filter) &&
      title(s).toLowerCase().includes(search.toLowerCase()) &&
      s.sport === sport,
  )
  return rows(list) + (list.length ? '' : '<p>没有符合条件的记录。</p>') + sample()
}
function review() {
  return (
    '<div class="heading row"><h1>比赛复盘</h1>' +
    btn('import', '导入录像', 'Upload', 'primary') +
    '</div><div class="row wrap">' +
    pills({ all: '全部', match: '比赛', train: '训练', video: '录像' }, filter, 'filter') +
    '<input id="search" type="search" class="gl-field" placeholder="搜索选手、录像" value="' +
    esc(search) +
    '"></div><section class="gl-card padded" id="records">' +
    reviewRows() +
    '</section>'
  )
}
function classroom() {
  const c = classes[group]
  if (!c)
    return (
      '<div class="heading"><h1>教学管理</h1></div>' +
      section(
        '我的班级',
        '<p>添加学生名单，布置定点考核。每位学生的训练成绩可以导出表格。</p>' +
          btn('newClass', '创建班级', 'Plus', 'primary'),
      )
    )
  const records = history.filter((s) => s.classId === c.id && s.sport === sport)
  return (
    '<div class="row wrap"><h1>教学管理</h1>' +
    btn('newClass', '创建班级', 'Plus') +
    '</div>' +
    section(
      '班级名单',
      '<div class="row wrap">' +
        select(
          'groups',
          '',
          classes.map((c) => c.name),
          group,
        ) +
        btn('editClass', '编辑名单', 'Pencil') +
        btn('exportClass', '成绩表', 'Download') +
        '</div><p>' +
        esc(c.task || '定点练习') +
        ' · ' +
        sportName[sport] +
        ' · ' +
        zones[c.zone] +
        ' · ' +
        c.goal +
        ' 球</p>' +
        c.students
          .map((n, i) => {
            const scores = records.filter((s) => s.names[0] === n)
            return (
              '<div class="entry"><span class="tile">' +
              (i + 1) +
              '</span><span class="grow"><b>' +
              esc(n) +
              '</b><small>' +
              scores.length +
              ' 次训练</small></span>' +
              (scores.length ? btn('open:' + scores[0].id, label(scores[0])) : '') +
              btn('assess:' + i, '考核', 'Play') +
              '</div>'
            )
          })
          .join(''),
      btn('editTask', '修改任务', 'ClipboardList'),
    ) +
    section('班级训练记录', rows(records) || '<p>暂无成绩</p>')
  )
}
function render() {
  nav.hidden = false
  nav.innerHTML = Object.entries(tabs)
    .map(
      ([k, [i, t]]) =>
        '<button class="gl-dock-item" ' +
        (page === k ? 'aria-current="page"' : '') +
        ' data-a="' +
        k +
        '">' +
        icon(i) +
        t +
        '</button>',
    )
    .join('')
  app.innerHTML =
    '<header><button class="brand" data-a="home"><img src="logo.svg" alt="">CourtVision</button>' +
    switcher() +
    '<div class="actions"><small class="today">' +
    new Date().toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'short' }) +
    '</small><button class="gl-round" data-glass="round" data-a="settings" aria-label="设置">' +
    icon('Settings2', 21) +
    '</button></div></header>' +
    {
      home,
      match: () =>
        hero() +
        section(
          '比赛记录',
          rows(history.filter((s) => s.type === 'match' && s.sport === sport)) || sample(),
          btn('demo', '模拟比赛', 'Play'),
        ),
      review,
      train: training,
      class: classroom,
    }[page]()
  if (page === 'train')
    for (const zone in zones) map($('#' + zone), { sport, type: 'train', zone, events: [] }, false)
  if ($('#groups'))
    $('#groups').onchange = (e) => {
      group = +e.target.value
      render()
    }
  if ($('#search'))
    $('#search').oninput = (e) => {
      search = e.target.value
      $('#records').innerHTML = reviewRows()
    }
}
function setup() {
  modal(
    '比赛设置',
    '<div class="pair">' +
      field('a', 'A 方', config.names[0], 'required') +
      field('b', 'B 方', config.names[1], 'required') +
      '</div>' +
      select('double', '比赛形式', ['单打', '双打'], +config.double) +
      select('first', '先发球', ['A 方', 'B 方'], config.first) +
      (sport === 'pickle'
        ? select(
            'mode',
            '11 分制 · 净胜 2 分',
            { side: '传统发球得分制', rally: '课堂每球得分制' },
            config.mode,
          )
        : '<small>一盘制 · 平分后净胜两分 · 6 平抢七</small>'),
    () => {
      config = {
        names: [$('#a').value.trim() || 'A', $('#b').value.trim() || 'B'],
        double: !!+$('#double').value,
        first: +$('#first').value,
        mode: $('#mode')?.value || config.mode,
      }
      localStorage.matchConfig = JSON.stringify(config)
      dialog.close()
      render()
    },
    '保存设置',
  )
}
function preferences() {
  modal(
    '设置',
    select(
      'theme',
      '外观',
      { auto: '跟随系统', light: '浅色', dark: '深色' },
      localStorage.theme || 'auto',
    ) +
      (native
        ? ''
        : box('glass', '减少透明效果', document.documentElement.classList.contains('gl-plain'))) +
      '<small>录像与成绩仅存本机，清除数据前请先导出。</small>' +
      btn('help', '拍摄指南', 'CircleHelp') +
      (web ? btn('join', '加入计分', 'MonitorSmartphone') : ''),
  )
  $('#theme').onchange = (e) => {
    const t = e.target.value
    if (t === 'auto') {
      delete localStorage.theme
      delete document.documentElement.dataset.theme
    } else localStorage.theme = document.documentElement.dataset.theme = t
  }
  if ($('#glass')) $('#glass').onchange = (e) => window.LiquidGlass.plain(e.target.checked)
}
function editGroup(edit) {
  const c = edit ? classes[group] : { id: serial(), students: [], zone: 'deep', goal: 10 }
  modal(
    edit ? '编辑班级' : '创建班级',
    field('name', '班级名称', c.name, 'required') +
      '<label>学生姓名，每行一人<textarea id="students" class="gl-field" rows="6" required>' +
      esc(c.students.join('\n')) +
      '</textarea></label><small>同名学生请附学号，改名后原成绩仍按旧姓名保留。</small>',
    () => {
      const students = $('#students')
        .value.split(/[\n，,]/)
        .map((s) => s.trim())
        .filter(Boolean)
      if (!students.length || new Set(students).size !== students.length) {
        $('#students').setCustomValidity('请填写学生姓名并区分同名学生')
        $('#students').reportValidity()
        $('#students').oninput = (e) => e.target.setCustomValidity('')
        return
      }
      Object.assign(c, { name: $('#name').value, students })
      if (!edit) {
        classes.push(c)
        group = classes.length - 1
      }
      localStorage.classes = JSON.stringify(classes)
      dialog.close()
      render()
    },
  )
}
function editTask() {
  const c = classes[group]
  modal(
    '布置考核',
    field('task', '任务名称', c.task || '定点练习') +
      select('zone', '目标区域', zones, c.zone) +
      field('goal', '球数', c.goal, 'type="number" min="1" max="200" required'),
    () => {
      Object.assign(c, { task: $('#task').value, zone: $('#zone').value, goal: +$('#goal').value })
      localStorage.classes = JSON.stringify(classes)
      dialog.close()
      render()
    },
  )
}
async function loadHistory() {
  history = (await store()).sort((a, b) => b.date - a.date)
  render()
}
function create(type, props = {}) {
  return {
    id: serial(),
    date: Date.now(),
    sport,
    type,
    ...config,
    q: read('q' + sport, defaults()),
    elapsed: 0,
    events: [],
    poses: [],
    ...props,
  }
}
let startAt,
  wake,
  rally = false,
  lastAction = -10,
  voice = localStorage.voice === 'true'
function save() {
  const s = session
  if (!s || s.demo) return
  if (startAt && !s.end) {
    const now = Date.now()
    s.elapsed += (now - startAt) / 1000
    startAt = now
  }
  return store(s.id, s).catch(() => toast('存储失败，请导出成绩并检查本地空间'))
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) save()
})
window.addEventListener('pagehide', save)
function newTraining(zone, index) {
  const c = classes[group]
  if (index != null)
    return enter(
      create('train', {
        zone,
        classId: c.id,
        task: c.task,
        goal: c.goal,
        names: [c.students[index]],
        title: c.students[index] + ' · ' + (c.task || zones[zone]),
      }),
    )
  modal(
    zones[zone],
    field('player', '训练人', '选手 A') +
      field('count', '本组球数', 10, 'type="number" min="1" max="200" required') +
      '<p>点按画面标记落点，系统判断是否命中目标区。没有落地的球可记为未命中。</p>',
    () => {
      const name = $('#player').value || '选手 A'
      const s = create('train', {
        zone,
        goal: +$('#count').value,
        names: [name],
        title: name + ' · ' + zones[zone],
      })
      dialog.close()
      enter(s)
    },
    '开始训练',
  )
}
async function enter(s, blob, watch = false) {
  pending = null
  queue = []
  rally = false
  lastAction = -10
  session = s
  startAt = s.end || watch ? null : Date.now()
  if (s.type === 'video') s.events.sort((a, b) => a.t - b.t)
  nav.hidden = true
  app.innerHTML = `<header class="workhead"><button class="gl-round" data-glass="round" aria-label="返回" data-a="leave">${icon('ChevronLeft')}</button><div class="grow"><b>${esc(s.demo ? '球路模拟 · ' + sportName[s.sport] : title(s))}</b><small>${sportName[s.sport]} · ${s.type === 'match' ? (s.double ? '双打' : '单打') : s.type === 'train' ? zones[s.zone] : '录像复盘'} · <span id="elapsed">${clock(s.elapsed)}</span></small></div>${btn('help', '', 'CircleHelp')}${btn(s.end ? 'resume' : 'end', s.end ? (s.type === 'video' ? '继续编辑' : '继续记录') : '结束保存', '', 'primary')}</header>
 <div id="livebar" hidden></div><div class="workspace"><div class="stack"><section class="gl-card padded" id="stage"></section>
 <section class="gl-card padded" id="analysis"></section></div><div class="stack"><section class="gl-card padded" id="score"></section>
 <section class="gl-card padded" id="events"></section></div></div>
 <div class="actions footer">${(web && !watch && s.type === 'match' && !s.end && !s.demo ? btn('pair', '连接计分端', 'MonitorSmartphone') : '') + btn('export', '导出记录', 'Download') + btn('note', '教师评语', 'NotebookPen') + (s.demo ? '' : btn('delete', '删除记录', 'Trash2', 'ghost'))}</div>`
  stage = new Stage(s, signal, watch)
  if (watch && !s.end) {
    const button = $('[data-a=end]')
    button.dataset.a = 'resume'
    button.textContent = '继续比赛'
  }
  if (stage.live) {
    refresh()
    save()
    scrollTo(0, 0)
    keepAwake()
    await stage.camera()
  } else if (blob) await stage.open(blob)
  else if (s.video) {
    const video = await store(s.id, undefined, 'video')
    if (video && session === s) await stage.open(video, false)
  }
  if (session !== s || stage.live) return
  if (stage.file && s.type !== 'train') {
    // Keep a sorted view for old recordings, without changing the live match log.
    if (s.type === 'match') stage.recordedEvents = s.events.slice().sort((a, b) => a.t - b.t)
    $('#elapsed').textContent = '录像时间'
  }
  refresh()
  save()
  scrollTo(0, 0)
}
setInterval(() => {
  if (!session) return
  if (!stage.file || session.type === 'train')
    $('#elapsed').textContent = clock(session.elapsed + (startAt ? (Date.now() - startAt) / 1000 : 0))
  if ($('#bones')?.checked) analysis()
}, 1500)
setInterval(() => {
  if (session && !session.end) save()
}, 15000)
function signal(a, e) {
  const s = session
  if (a === 'save') return save()
  if (a === 'time') return syncReplay(e)
  if (a === 'seek' || a === 'switch') {
    pending = null
    candidate()
    if (a === 'seek') return
  }
  if (a === 'switch') {
    rally = false
    lastAction = -10
    livebar()
    return
  }
  if (a === 'next') return playNext()
  if (s.end || (s.type === 'match' && stage.file)) return
  if (a === 'point' && !document.body.classList.contains('courtside'))
    return mark({ pos: e, t: stage.time })
  if (a === 'candidate') {
    if (s.type === 'video' && stage.file && s.locked) {
      const result = replayDecision(s, e)
      if (result) {
        push({ ...e, ...result, auto: true })
        $('#result').textContent = result.text
      }
      return
    }
    if (s.type === 'match' && (score(s).done || stage.file)) return
    if (s.type === 'match' && (stage.live || s.demo) && s.locked) {
      if (e.t < lastAction && s.demo) {
        lastAction = -10
        rally = false
      }
      if (e.t < lastAction + 0.95) return
      const result = decide(s, e, rally)
      if (result) {
        rally = !!result.live
        push({ ...e, ...result, auto: true })
        $('#result').textContent = result.text
        return
      }
    }
    pending = e
    candidate()
  }
}
async function keepAwake() {
  if (native) {
    native.wake(!!stage?.live)
    return
  }
  if (!navigator.wakeLock || !stage?.live || document.hidden || (wake && !wake.released)) return
  try {
    const owner = stage,
      lock = await navigator.wakeLock.request('screen')
    if (stage === owner) wake = lock
    else lock.release()
  } catch {}
}
document.addEventListener('visibilitychange', keepAwake)
function announce() {
  if (!voice || !(native || window.speechSynthesis)) return
  const g = score(session),
    a = g.server
  const t = g.done
    ? session.names[g.champ] + ' 获胜'
    : g.second
      ? '二发'
      : session.names[a] + ' 发球，' + g.display[a] + ' 比 ' + g.display[1 - a]
  if (native) return native.speak(t)
  const msg = new SpeechSynthesisUtterance(t)
  msg.lang = 'zh-CN'
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(msg)
}
function livebar() {
  if (!stage?.live && !stage?.demo) return
  const s = session,
    g = score(s),
    big = document.body.classList.contains('courtside')
  const active = (stage.stream || stage.demo) && s.locked && !stage.edit && $('#ball').checked && !g.done
  $('#livebar').hidden = false
  $('#livebar').innerHTML =
    '<span class="liveState ' +
    (active ? 'on' : '') +
    '">' +
    (g.done
      ? '比赛结束'
      : stage.edit
        ? '确认场线'
        : active
          ? '实时判线'
          : stage.stream
            ? '鹰眼暂停'
            : '手动计分') +
    '</span>' +
    btn('side', '近场 ' + (nearSide(s, g) === 0 ? 'A' : 'B'), 'RefreshCw') +
    (native || window.speechSynthesis
      ? btn('voice', voice ? '报分开' : '报分', 'AudioLines', voice ? 'primary' : 'fill')
      : '') +
    (stage.edit ? '' : btn('big', big ? '退出大屏' : '大屏', 'Maximize2'))
}
function candidate() {
  const c = $('#candidate')
  if (!c) return
  c.innerHTML = pending
    ? '<div class="gl-block"><b>' +
      clock(pending.t) +
      ' · ' +
      (pending.status === '待确认' ? '待确认' : '疑似' + pending.status) +
      '</b><div class="actions">' +
      btn('accept', '记录落点', 'Check') +
      btn('ignore', '忽略', 'X') +
      '</div></div>'
    : ''
}
function syncReplay(t, force = false) {
  const s = session
  const events = stage.recordedEvents || s.events
  const count = countAt(events, matchTime(s, t))
  if (!force && stage.scoreIndex === count) return
  stage.scoreIndex = count
  scorePanel(score({ ...s, events: events.slice(0, count) }))
}
function scorePanel(g = score(session)) {
  const s = session
  const playback = stage.file && s.type !== 'train'
  const readOnly = s.end || (playback && s.type === 'match')
  if (playback) {
    $('#replayScore').innerHTML = s.names.map((name, i) =>
      '<div><i class="' + (g.done ? g.champ === i ? 'winner' : '' : g.server === i ? 'serving' : '') +
      '"></i><span>' + esc(name) + '</span>' +
      (s.sport === 'tennis' ? '<small>' + g.games[i] + ' 局</small>' : '') +
      '<b>' + g.display[i] + '</b></div>'
    ).join('')
  }
  let html = ''
  if (s.type === 'match' || playback) {
    html =
      '<div class="row"><h2>' + (playback ? '此刻比分' : '实时比分') + '</h2><small>' +
      esc(
        g.done
          ? s.names[g.champ] + ' 获胜'
          : s.names[g.server] +
              ' 发球' +
              (s.sport === 'tennis'
                ? g.second
                  ? ' · 二发'
                  : ' · 一发'
                : s.double && s.mode === 'side'
                  ? ' · 第 ' + g.no + ' 发球员'
                  : ''),
      ) +
      '</small></div><div class="pair">' +
      s.names
        .map(
          (n, i) =>
            '<button data-a="win:' +
            i +
            '" class="player gl-block" ' +
            (readOnly || g.done ? 'disabled' : '') +
            '><b>' +
            esc(n) +
            '</b><strong>' +
            g.display[i] +
            '</strong><small>' +
            [s.sport === 'tennis' && g.games[i] + ' 局',
              !readOnly && !g.done && (playback ? '补记回合 +' : '赢下回合 +')].filter(Boolean).join(' · ') +
            '</small></button>',
        )
        .join('') +
      '</div>'
    if (!readOnly && !g.done)
      html +=
        '<div class="actions">' +
        (s.sport === 'tennis' ? btn('fault', g.second ? '二发失误' : '一发失误', 'Flag') : '') +
        btn('undo', '撤销', 'Undo2') +
        btn('bookmark', '精彩球', 'Bookmark') +
        (playback ? btn('side', '近场 ' + (nearSide(s, g) ? 'B' : 'A'), 'RefreshCw') : '') +
        '</div>'
    if (g.done && !readOnly) html += btn('undo', '撤销最后一球', 'Undo2')
  } else if (s.type === 'train') {
    html =
      '<h2>' +
      zones[s.zone] +
      '</h2><div class="stat"><strong>' +
      s.events.filter((e) => e.hit).length +
      '</strong> 命中 / ' +
      s.events.length +
      ' 球</div><progress max="' +
      s.goal +
      '" value="' +
      s.events.length +
      '"></progress><p>' +
      (s.events.length >= s.goal
        ? '本组已完成，请结束保存。'
        : '共 ' + s.goal + ' 球，点画面记录实际落点。') +
      '</p>' +
      (s.end
        ? ''
        : '<div class="actions">' + btn('miss', '未命中', 'X') + btn('undo', '撤销', 'Undo2') + '</div>')
  } else
    html =
      '<h2>录像标记</h2><p>开启骨架分析后播放视频，自动采样角度和站位。点按画面补记落点。</p>' +
      (s.end
        ? ''
        : '<div class="actions">' +
          btn('bookmark', '精彩球', 'Bookmark') +
          btn('undo', '撤销', 'Undo2') +
          '</div>')
  $('#score').innerHTML = html + '<div id="candidate"></div>'
  candidate()
}
function mark(e) {
  if (session.type === 'train')
    return push({
      ...e,
      hit: target(session, ...e.pos),
      text: target(session, ...e.pos) ? '命中目标' : '未命中',
    })
  push({ ...e, text: '落点 · ' + call(e.pos, session) })
}
function removeEvent(s, i) {
  const [removed] = s.events.splice(i, 1)
  if (s.type === 'video' && removed?.auto) (s.ignored ??= []).push(removed.t)
}
function push(e) {
  const s = session
  if (s.end || (s.type === 'match' && stage.file)) return
  const t = e.t ?? stage.time
  if (s.type === 'train' && s.events.length >= s.goal) return toast('已完成本组球数')
  if (e.winner != null || e.type === 'fault') {
    if ((s.type === 'video' ? scoreAt(s, t) : score(s)).done) return
    rally = false
    lastAction = stage.time
    e.text = (e.text || '回合胜方') + (e.winner != null ? ' · ' + s.names[e.winner] : '')
  }
  pending = null
  const item = { t, ...e }
  if (s.type === 'video') s.events.splice(countAt(s.events, t), 0, item)
  else s.events.push(item)
  refresh()
  save()
  if (s.type === 'match' && (e.winner != null || e.type === 'fault')) announce()
}
function analysis() {
  const s = session,
    mode = $('#mapMode')?.value || 'points'
  $('#analysis').innerHTML =
    '<div class="row"><h2>球场分析</h2>' +
    select(
      'mapMode',
      '',
      { points: '落点分布', all: '站位热图', near: '近场热图', far: '远场热图' },
      mode,
    ) +
    '</div><canvas width="640" height="335" id="map"></canvas><small id="samples"></small><h3>训练建议</h3>' +
    (actionAdvice(s)
      .map((t) => '<p>' + t + '</p>')
      .join('') || '<p>记录落点或分析动作后，按本场数据生成建议。</p>') +
    (s.note ? '<h3>教师评语</h3><p>' + esc(s.note) + '</p>' : '')
  $('#mapMode').onchange = analysis
  $('#samples').textContent =
    map($('#map'), s, mode !== 'points', mode) +
    (mode === 'points' ? ' 个落点 · 图左侧为远场' : ' 个脚部采样 · 按场区汇总')
}
function refresh() {
  if (stage.file && session.type !== 'train') syncReplay(stage.time, true)
  else scorePanel()
  livebar()
  analysis()
  const s = session
  $('#events').innerHTML =
    '<div class="row"><h2>回合时间线</h2>' +
    btn('playlist', '集锦', 'Play') +
    '</div>' +
    (!s.events.length ? '<p>计分和落点会记录在这里。导入或录制视频后可以回看。</p>' : '') +
    '<div class="scrollList">' +
    s.events
      .map(
        (e, i) =>
          '<button class="entry" data-a="event:' +
          i +
          '"><small>' +
          eventClock(s, e) +
          '</small><span class="grow">' +
          esc(e.text) +
          '</span>' +
          icon('ChevronRight', 16) +
          '</button>',
      )
      .reverse()
      .join('') +
    '</div>'
  remote?.publish()
}
function eventClock(s, e) {
  if (!stage.file) return clock(e.t)
  if (fileTime(s, e) < 0) return '录像前'
  return inRecording(s, e) ? clock(fileTime(s, e)) : '录像后'
}
function playNext() {
  if (!queue.length) return
  const e = queue.shift()
  const t = stage.file ? fileTime(session, e) : e.t
  stage.seek(t - 3)
  stage.limit = Math.min(t + 2, stage.length || Infinity)
  stage.playing(true)
}
function eventDetail(i) {
  const s = session,
    e = s.events[i]
  if (stage.file) {
    stage.playing(false)
    if (inRecording(s, e)) stage.seek(fileTime(s, e))
  }
  modal(
    eventClock(s, e) + ' · 回合详情',
    '<p>' +
      esc(e.text) +
      '</p>' +
      ((stage.file && inRecording(s, e)) || s.demo ? btn('replay:' + i, '回看前后 5 秒', 'Play', 'primary') : '') +
      (!s.end && !(s.type === 'match' && stage.file)
        ? (s.type === 'match' || s.type === 'video'
            ? s.names.map((n, w) => btn('assign:' + i + ',' + w, '判给 ' + esc(n), 'Flag')).join('')
            : s.type === 'train'
              ? btn('flip:' + i, '改为' + (e.hit ? '未命中' : '命中'), 'Flag')
              : '') + btn('remove:' + i, '移除此条', 'Trash2')
        : ''),
  )
}
async function leave(end = false, remove = false) {
  const s = session
  await stage.stop()
  if (end) s.end = Date.now()
  if (end && startAt) s.elapsed += (Date.now() - startAt) / 1000
  if (!remove) await save()
  native?.wake(false)
  wake?.release()
  wake = null
  window.speechSynthesis?.cancel()
  document.body.classList.remove('courtside')
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
  stage.close()
  remote?.close()
  remote = null
  stage = null
  session = null
  if (remove) {
    await store(s.id, null)
    await store(s.id, null, 'video')
  }
  if (end && !s.demo) {
    page = 'review'
    filter = 'all'
    search = ''
  }
  await loadHistory()
  scrollTo(0, 0)
}
function pick(kind) {
  upload = kind
  $('#upload').value = ''
  $('#upload').click()
}
$('#upload').onchange = async (e) => {
  const f = e.target.files[0]
  if (!f) return
  if (upload === 'reference') return stage.reference(f)
  if (stage) return stage.open(f)
  await enter(create('video', { title: f.name }), f)
}
function exportSession() {
  const s = session
  csv(
    [
      ['项目', '名称', '时间', '事件', '横向比例', '纵向比例', '膝角', '肘角', '评语'],
      ...s.events.map((e) => [
        sportName[s.sport],
        title(s),
        e.t.toFixed(2),
        e.text,
        e.pos?.[0],
        e.pos?.[1],
        '',
        '',
        s.note,
      ]),
      ...s.poses.map((p) => [
        sportName[s.sport],
        title(s),
        p.t.toFixed(2),
        '姿态',
        '',
        '',
        p.knee,
        p.elbow,
      ]),
    ],
    'CourtVision-' + s.id,
  )
}
async function act(a, k) {
  const s = session,
    c = classes[group]
  if (tabs[a]) {
    page = a
    render()
    scrollTo(0, 0)
    return
  }
  switch (a) {
    case 'sport':
      sport = localStorage.sport = k
      render()
      break
    case 'filter':
      filter = k
      render()
      break
    case 'setup':
      setup()
      break
    case 'settings':
      preferences()
      break
    case 'close':
      dialog.close()
      break
    case 'help':
      modal(
        '拍摄与标定',
          '<p>把设备横放在底线后方正中，架高固定，拍全四角及线外。优先使用黄绿球或橙球，避开同色背景。</p><p>开始比赛后核对近场选手，拖动四角对齐最外侧白线，点「确认并开始」。移动机位后请重新标定。</p><p>实时判线为试用功能，可能漏判或误记。程序只尝试处理方向明确的明显出界。发球区、触网、二跳和未接到的球请手动判定。点比分补分，点撤销纠错。</p>',
      )
      break
    case 'start':
      return enter(create('match'))
    case 'demo':
      return enter(create('match', { demo: true, locked: true, near: 1, q: defaults() }))
    case 'zone':
      return newTraining(k)
    case 'assess':
      return newTraining(c.zone, +k)
    case 'newClass':
      return editGroup(false)
    case 'editClass':
      return editGroup(true)
    case 'editTask':
      return editTask()
    case 'exportClass':
      return csv(
        [
          ['班级', '学生', '项目', '任务', '时间', '目标', '命中', '已打', '要求', '教师评语'],
          ...history
            .filter((s) => s.classId === c.id && s.sport === sport)
            .map((s) => [
              c.name,
              s.names[0],
              sportName[s.sport],
              s.task,
              date(s.date),
              zones[s.zone],
              s.events.filter((e) => e.hit).length,
              s.events.length,
              s.goal,
              s.note,
            ]),
        ],
        c.name + '-训练成绩',
      )
    case 'import':
    case 'reference':
      return pick(a)
    case 'open': {
      const item = history.find((s) => s.id === k)
      return enter(item, null, !!(page === 'review' && item.video && item.type === 'match'))
    }
    case 'win':
      return push({ winner: +k })
    case 'fault':
      return push({ type: 'fault', text: (stage.file ? scoreAt(s, stage.time) : score(s)).second ? '双误' : '一发失误' })
    case 'miss':
      return push({ hit: false, text: '未命中' })
    case 'bookmark':
      return push({ text: '精彩球', star: true })
    case 'pair':
      if (!remote || remote.closed) remote = host(s, act)
      else if (remote.id) remote.show()
      break
    case 'unpair':
      remote?.close()
      remote = null
      dialog.close()
      break
    case 'join':
      join()
      break
    case 'side':
      stage.resetTracking()
      s.near = 1 - (s.near ?? 0)
      rally = false
      if (stage.file) syncReplay(stage.time, true)
      livebar()
      save()
      break
    case 'voice':
      voice = !voice
      localStorage.voice = String(voice)
      livebar()
      if (voice) announce()
      else if (native) native.speak('')
      else window.speechSynthesis?.cancel()
      break
    case 'big': {
      const on = document.body.classList.toggle('courtside')
      if (on) {
        document.documentElement.requestFullscreen?.().catch(() => {})
        keepAwake()
        scrollTo(0, 0)
      } else if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
      livebar()
      break
    }
    case 'accept':
      if (pending) mark(pending)
      break
    case 'ignore':
      pending = null
      candidate()
      break
    case 'undo':
      rally = false
      lastAction = stage.time
      if (s.type === 'video') {
        const i = countAt(s.events, stage.time) - 1
        if (i < 0) return toast('此刻之前还没有记录')
        removeEvent(s, i)
      } else s.events.pop()
      refresh()
      save()
      break
    case 'event':
      eventDetail(+k)
      break
    case 'assign':
    case 'flip':
    case 'remove': {
      const [i, w] = k.split(',').map(Number),
        e = s.events[i]
      if (a === 'assign') Object.assign(e, { winner: w, type: 'point', live: false, text: '改判 · ' + s.names[w] })
      if (a === 'flip') Object.assign(e, { hit: !e.hit, text: e.hit ? '未命中' : '命中目标' })
      if (a === 'remove') removeEvent(s, i)
      dialog.close()
      refresh()
      save()
      break
    }
    case 'playlist':
    case 'replay':
      dialog.close()
      if (!stage.file && !s.demo) return toast('需要关联录像才能回放')
      queue = a === 'replay' ? [s.events[k]] : s.events.filter((e) => e.star)
      if (stage.file) queue = queue.filter(e => inRecording(s, e))
      if (!queue.length && a === 'playlist')
        queue = s.events.filter(e => !stage.file || inRecording(s, e))
      if (!queue.length) return toast('先标记精彩球或记录回合')
      playNext()
      break
    case 'export':
      exportSession()
      break
    case 'note':
      modal(
        '教师评语',
        '<textarea class="gl-field" id="note" rows="5">' + esc(s.note) + '</textarea>',
        () => {
          s.note = $('#note').value
          dialog.close()
          analysis()
          save()
        },
      )
      break
    case 'resume':
      if (s.type === 'match') {
        stage.close()
        delete s.end
        return enter(s)
      }
      delete s.end
      startAt = Date.now()
      $('[data-a=resume]').dataset.a = 'end'
      $('[data-a=end]').textContent = '结束保存'
      refresh()
      save()
      break
    case 'end':
    case 'leave':
      return leave(a === 'end')
    case 'delete':
      modal(
        '删除本地记录',
        '<p>同时删除这场比赛的本地录像和分析数据。</p>',
        () => {
          dialog.close()
          leave(false, true)
        },
        '确认删除',
      )
      break
    default:
      return stage?.action(a)
  }
}
document.addEventListener('click', (e) => {
  const node = e.target.closest('[data-a]')
  if (!node) return
  act(...node.dataset.a.split(':')).catch((err) => {
    console.error(err)
    toast('操作未完成，请检查浏览器权限和存储空间')
  })
})
if (native)
  window.courtBack = () => {
    if (dialog.open) dialog.close()
    else if (document.body.classList.contains('courtside')) act('big')
    else if (session) act('leave')
    else if (page !== 'home') act('home')
    else native.background()
  }
loadHistory().catch(() => {
  render()
  toast('本地数据库无法打开，请允许站点存储')
})
if (web && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(console.warn)
