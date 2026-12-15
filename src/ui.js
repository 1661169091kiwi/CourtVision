import {
  House,
  ScanLine,
  Target,
  ChartNoAxesCombined,
  GraduationCap,
  Settings2,
  Play,
  Film,
  ChevronRight,
  ChevronLeft,
  Plus,
  Check,
  Camera,
  Video,
  Undo2,
  Download,
  Trash2,
  Pause,
  Upload,
  Activity,
  Timer,
  Users,
  CheckCheck,
  Trophy,
  History,
  CalendarDays,
  CircleHelp,
  Crosshair,
  PersonStanding,
  Square,
  Flag,
  RefreshCw,
  Bookmark,
  MonitorSmartphone,
  Sun,
  Moon,
  Ellipsis,
  Clock3,
  Route,
  FolderOpen,
  ArrowUpRight,
  Focus,
  Share2,
  Clapperboard,
  ClipboardList,
  Pencil,
  X,
  Maximize2,
  ShieldCheck,
  ChartColumn,
  SwitchCamera,
  NotebookPen,
  Radio,
  LayoutDashboard,
  SlidersHorizontal,
  AudioLines,
  ImagePlay,
  ArrowRight,
  BookOpen,
} from 'lucide'
const icons = {
  House,
  ScanLine,
  Target,
  ChartNoAxesCombined,
  GraduationCap,
  Settings2,
  Play,
  Film,
  ChevronRight,
  ChevronLeft,
  Plus,
  Check,
  Camera,
  Video,
  Undo2,
  Download,
  Trash2,
  Pause,
  Upload,
  Activity,
  Timer,
  Users,
  CheckCheck,
  Trophy,
  History,
  CalendarDays,
  CircleHelp,
  Crosshair,
  PersonStanding,
  Square,
  Flag,
  RefreshCw,
  Bookmark,
  MonitorSmartphone,
  Sun,
  Moon,
  Ellipsis,
  Clock3,
  Route,
  FolderOpen,
  ArrowUpRight,
  Focus,
  Share2,
  Clapperboard,
  ClipboardList,
  Pencil,
  X,
  Maximize2,
  ShieldCheck,
  ChartColumn,
  SwitchCamera,
  NotebookPen,
  Radio,
  LayoutDashboard,
  SlidersHorizontal,
  AudioLines,
  ImagePlay,
  ArrowRight,
  BookOpen,
}
export const $ = (s) => document.querySelector(s)
export const esc = (x) =>
  String(x ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
export function icon(name, size = 19) {
  if (!name) return ''
  const node = icons[name],
    attrs = (o) =>
      Object.entries(o)
        .map(([k, v]) => k + '="' + v + '"')
        .join(' ')
  return (
    '<svg aria-hidden="true" ' +
    attrs({ ...node[1], width: size, height: size, 'stroke-width': 1.9 }) +
    '>' +
    node[2].map(([tag, a]) => '<' + tag + ' ' + attrs(a) + '/>').join('') +
    '</svg>'
  )
}
export const btn = (a, t, i = '', style = 'fill') =>
  '<button type="button" data-a="' +
  a +
  '" class="gl-btn gl-btn-' +
  style +
  '">' +
  icon(i) +
  t +
  '</button>'
export const box = (id, t, on = false) =>
  '<label class="row option">' +
  t +
  '<input type="checkbox" id="' +
  id +
  '" class="gl-switch" ' +
  (on ? 'checked' : '') +
  '></label>'
export const field = (id, t, v = '', extra = '') =>
  '<label>' +
  t +
  '<input class="gl-field" id="' +
  id +
  '" maxlength="40" value="' +
  esc(v) +
  '" ' +
  extra +
  '></label>'
export const select = (id, t, options, v) =>
  '<label>' +
  t +
  '<select class="gl-field" id="' +
  id +
  '">' +
  Object.entries(options)
    .map(
      ([k, n]) =>
        '<option ' + (k == v ? 'selected' : '') + ' value="' + esc(k) + '">' + esc(n) + '</option>',
    )
    .join('') +
  '</select></label>'
export const clock = (n) =>
  [Math.floor(n / 60), Math.floor(n % 60)].map((x) => String(x).padStart(2, '0')).join(':')
export const date = (n) =>
  new Date(n).toLocaleString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
let timer
export function toast(t) {
  const el = $('#toast')
  el.hidden = false
  el.textContent = t
  clearTimeout(timer)
  timer = setTimeout(() => (el.hidden = true), 3100)
}
export const dialog = $('dialog')
export function modal(t, body, submit, label = '确定') {
  dialog.innerHTML =
    '<form class="stack"><div class="row"><h2 id="dt">' +
    t +
    '</h2><button type="button" class="gl-icon-btn" data-a="close" aria-label="关闭">' +
    icon('X') +
    '</button></div>' +
    body +
    (submit ? '<button class="gl-btn gl-btn-primary gl-btn-lg">' + label + '</button>' : '') +
    '</form>'
  dialog.querySelector('form').onsubmit = (e) => {
    e.preventDefault()
    if (submit) submit()
  }
  if (!dialog.open) dialog.showModal()
}
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) {
    const r = dialog.getBoundingClientRect()
    if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right)
      dialog.close()
  }
})
export function download(blob, name) {
  const bridge = window.CourtAndroid
  if (bridge) {
    if (!bridge.save(name, blob.type.split(';')[0] || 'application/octet-stream'))
      return toast('请等待当前导出完成')
    window.cancelExport = () => {
      delete window.writeExport
      delete window.cancelExport
    }
    window.writeExport = async () => {
      let ok = false
      try {
        for (let at = 0; at < blob.size; at += 49152) {
          const data = new Uint8Array(await blob.slice(at, at + 49152).arrayBuffer())
          if (!bridge.chunk(btoa(String.fromCharCode(...data)))) throw Error('write')
        }
        ok = true
      } catch {
      } finally {
        toast(bridge.finishExport() && ok ? '已导出' : '导出失败，请检查存储空间')
        window.cancelExport()
      }
    }
    return
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
export function csv(rows, name) {
  const data = rows
    .map((row) =>
      row
        .map(
          (v) =>
            '"' +
            String(v ?? '')
              .replace(/^[\s]*[=+@-]/, "'$&")
              .replaceAll('"', '""') +
            '"',
        )
        .join(','),
    )
    .join('\r\n')
  download(new Blob(['\uFEFF' + data], { type: 'text/csv;charset=utf-8' }), name + '.csv')
}
const db = new Promise((resolve, reject) => {
  const r = indexedDB.open('courtvision-local', 1)
  r.onupgradeneeded = () => {
    for (const n of ['sessions', 'video']) r.result.createObjectStore(n)
  }
  r.onsuccess = () => resolve(r.result)
  r.onerror = () => reject(r.error)
})
export async function store(key, value, table = 'sessions') {
  const d = await db
  return new Promise((resolve, reject) => {
    const tx = d.transaction(table, value === undefined ? 'readonly' : 'readwrite'),
      obj = tx.objectStore(table)
    const r =
      key === undefined
        ? obj.getAll()
        : value === undefined
          ? obj.get(key)
          : value === null
            ? obj.delete(key)
            : obj.put(value, key)
    tx.oncomplete = () => resolve(r.result)
    tx.onabort = () => reject(tx.error)
  })
}
