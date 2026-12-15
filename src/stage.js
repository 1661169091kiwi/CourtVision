import { $, btn, box, clock, toast, download, store, esc, icon } from './ui.js'
import { defaults, plane, valid, calibrate, findBall, bounce, call, pose } from './vision.js'
import { direction } from './hawk.js'
import { GridTracker, refine, trajectory } from './grid.js'
import { matchTime } from './replay.js'
import { court, drawCourt, overlays } from './draw.js'
export class Stage {
  constructor(s, notify, watch = false) {
    this.live = s.type === 'match' && !s.demo && !s.end && !watch
    this.s = s
    this.memory = {}
    this.notify = notify
    this.demo = s.demo
    this.q = s.q
    this.path = []
    this.people = []
    this.at = 0
    this.lastBounce = -10
    this.lastFrame = -1
    this.lastPose = -1
    $('#stage').innerHTML = `<div class="screen">
    <div class="videoFrame"><video playsinline muted id="movie" preload="metadata"></video><canvas width="960" height="540" id="view"></canvas></div>
    <span class="badge" id="status"></span><span id="result" class="badge"></span>
    <div id="videoMessage" role="status" hidden></div>
    <div id="replayScore" hidden aria-label="此刻比分"></div></div>
    <div class="timeline"><button data-a="play" aria-label="播放或暂停" class="gl-icon-btn">${icon('Play')}</button><small id="time">00:00</small><input aria-label="播放进度" type="range" min="0" value="0" step=".01" max="9" id="seek"><select class="gl-field" id="rate" aria-label="倍速"><option value="1">1×</option><option value=".5">0.5×</option><option value=".25">0.25×</option><option value="2">2×</option></select></div>
    <div class="actions" id="sources"></div>
    <div class="actions" id="adjust" hidden>${btn('detect', '自动识别', 'ScanLine') + btn('resetQ', '重置', 'RefreshCw') + btn('cancelQ', '取消') + btn('lock', this.live ? '确认并开始' : '确认边界', 'Check', 'primary')}</div>
    <div id="switches">${box('ball', this.live || s.demo ? '实时鹰眼' : s.type === 'train' ? '球路追踪' : '复盘鹰眼', s.demo || this.live) + box('bones', '骨架分析') + box('grid', '场线', true)}</div>
    <p class="hint" id="msg"></p>
    <div id="compare" hidden><video playsinline muted controls id="ref"></video><div class="actions">${btn('align', '以当前两帧同步', 'Check') + btn('removeRef', '移除示范', 'X')}</div></div>`
    if (this.live) {
      const controls = $('#switches')
      const details = document.createElement('details')
      details.innerHTML = '<summary>画面选项</summary>'
      controls.replaceWith(details)
      details.append(controls)
    }
    this.v = $('#movie')
    this.ref = $('#ref')
    this.canvas = $('#view')
    this.ctx = this.canvas.getContext('2d')
    this.raw = document.createElement('canvas')
    this.raw.width = 640
    this.raw.height = 360
    this.cx = this.raw.getContext('2d', { willReadFrequently: true })
    this.v.onloadedmetadata = () => {
      this.resize()
      // Some mobile players defer decoding the first frame until a seek.
      if (this.file && this.v.readyState < 2 && !this.time && this.v.seekable.length)
        this.v.currentTime = 0.001
    }
    this.v.onended = () => {
      this.playing(false)
      if (this.limit) {
        this.limit = null
        this.notify('next')
      }
    }
    this.v.onerror = () => {
      if (this.dead || !this.file) return
      this.videoError(this.v.error?.code === 2
        ? '无法读取文件。请先将完整录像保存到手机或电脑，再重新导入。'
        : '无法解码这段录像。请用剪辑软件导出 H.264 编码的 MP4，再重新导入。')
    }
    $('#seek').oninput = (e) => this.seek(+e.target.value)
    $('#rate').onchange = (e) => {
      this.rateChosen = true
      this.v.playbackRate = this.ref.playbackRate = +e.target.value
    }
    $('#bones').onchange = () => {
      this.people = []
      this.lastPose = -1
      this.message(
        $('#bones').checked ? '正在本机加载 MoveNet，首次启动可能稍慢。' : '骨架已关闭，采样数据已保留。',
      )
    }
    $('#ball').onchange = () => {
      this.resetTracking()
      this.notify('switch')
      if (this.file && window.CourtAndroid && s.type === 'video' && !s.end && !this.rateChosen) {
        // Allow more frames around a bounce on slower phones.
        $('#rate').value = $('#ball').checked ? '.5' : '1'
        this.v.playbackRate = this.ref.playbackRate = +$('#rate').value
      }
      if (this.file && $('#ball').checked && !s.locked) {
        this.action('calibrate')
        this.q = calibrate(this.image()) || this.q
        return
      }
      if (this.file) return this.message(this.replayHint())
      this.message($('#ball').checked ? '正在追踪黄绿球或橙球。' : '鹰眼已暂停，可点按比分记分。')
    }
    this.canvas.onpointerdown = (e) => this.pointer(e)
    this.canvas.onpointermove = (e) => {
      if (this.drag != null) this.pointer(e)
    }
    this.canvas.onpointerup = this.canvas.onpointercancel = () => (this.drag = null)
    this.sources()
    this.message(
      s.demo
        ? '模拟球路 · 可试用自动标定和追踪，不计入个人记录。'
        : '点画面记落点。使用实拍时，请先校准场线。',
    )
    this.start = performance.now() - (this.live ? s.elapsed * 1000 : 0)
    this.playing(!!s.demo)
    this.loop()
  }
  message(t) {
    if (!this.dead) $('#msg').textContent = t
  }
  videoMessage(text) {
    if (this.dead) return
    $('#videoMessage').textContent = text
    $('#videoMessage').hidden = !text
  }
  videoError(text) {
    clearTimeout(this.loadTimer)
    this.playing(false)
    this.videoMessage(text)
    $('#ball').disabled = $('#bones').disabled = true
    this.message('点左上角返回，选择「导入录像」重试。')
  }
  replayHint() {
    if (this.s.type === 'match' && this.s.videoStart == null)
      return '旧版记录缺少开录时间，比分可能与画面错位。回看不会改分。'
    if (this.s.type === 'match' || this.s.end) return '比分跟随录像时间。开启复盘鹰眼查看球路，回看不会改分。'
    return $('#ball').checked
      ? '播放时分析球路，明显出界尝试自动计分。点比分可补记。'
      : '比分从 0 开始。播放前可开启复盘鹰眼，或暂停后点比分补记。'
  }
  get time() {
    return this.file
      ? this.v.currentTime
      : this.demo
        ? this.at
        : (performance.now() - (this.recStart || this.start)) / 1000
  }
  get length() {
    return this.file
      ? Number.isFinite(this.v.duration)
        ? this.v.duration
        : this.s.duration || 0
      : this.demo
        ? 9
        : 0
  }
  get picture() {
    return this.file || this.stream
  }
  sources() {
    const canPlay = !!this.file || !!this.demo
    $('.timeline').hidden = !canPlay
    $('#sources').hidden = !!this.edit
    $('#adjust').hidden = !this.edit
    $('#sources').innerHTML =
      (this.demo
        ? ''
        : this.stream
          ? this.recording
            ? btn('stopRec', '停止录像', 'Square', 'danger')
            : (this.s.video ? '' : btn('record', '开始录像', 'Video', 'primary')) +
              btn('off', '关闭相机', 'X')
          : this.file
            ? btn('download', '保存视频', 'Download') + btn('reference', '对比示范', 'Film')
            : btn('camera', '开启相机', 'Camera') +
              (this.s.type === 'match' ? '' : btn('import', '导入录像', 'Upload'))) +
      btn('calibrate', '球场标定', 'ScanLine') +
      (canPlay ? btn('backframe', '−0.04s') + btn('forward', '+0.04s') : '')
  }
  resize() {
    const ratio = this.v.videoWidth / this.v.videoHeight || 16 / 9
    this.canvas.width = ratio > 1 ? 960 : 540
    this.canvas.height = Math.round(this.canvas.width / ratio)
    this.raw.width = ratio > 1 ? 960 : 540
    this.raw.height = Math.round(this.raw.width / ratio)
  }
  playing(on) {
    this.run = on
    if (this.file) {
      if (on) {
        this.v.play().catch(error => {
          if (this.dead || error.name === 'AbortError' || this.v.error) return
          this.playing(false)
          this.videoMessage('播放未能启动，请再点一次播放。若仍无画面，请换用 H.264 MP4。')
        })
        if (this.ref.src) this.ref.play().catch(() => {})
      } else {
        this.v.pause()
        this.ref.pause()
      }
    }
    if (!this.dead) $('[data-a=play]').innerHTML = icon(on ? 'Pause' : 'Play')
  }
  seek(t) {
    t = Math.min(this.length, Math.max(0, t))
    this.resetTracking()
    this.people = []
    this.lastPose = -1
    this.notify('seek')
    if (this.file) this.v.currentTime = t
    else this.at = t
    if (this.ref.src) this.ref.currentTime = Math.max(0, t + (this.offset || 0))
  }
  async open(blob, save = true) {
    this.file = blob
    this.v.srcObject = null
    this.v.classList.add('playback')
    this.v.preload = 'auto'
    $('#ball').disabled = $('#bones').disabled = true
    this.videoMessage('正在读取录像…')
    this.loadTimer = setTimeout(() => {
      this.videoMessage('尚未读到画面，请点下方播放。若仍无画面，请先下载完整录像或转为 H.264 MP4。')
    }, 6000)
    this.v.onloadeddata = this.v.onplaying = () => {
      if (this.dead) return
      clearTimeout(this.loadTimer)
      if (!this.v.videoWidth || !this.v.videoHeight)
        return this.videoError('未检测到可播放的视频画面，请选择含视频轨道的 H.264 MP4。')
      this.videoMessage('')
      this.cx.drawImage(this.v, 0, 0, this.raw.width, this.raw.height)
      $('#ball').disabled = $('#bones').disabled = false
    }
    this.v.src = URL.createObjectURL(blob)
    this.v.load()
    if (this.s.type !== 'train') {
      $('#replayScore').hidden = false
      this.message(this.replayHint())
    }
    this.sources()
    this.playing(false)
    if (save && !this.s.demo) {
      try {
        await store(this.s.id, blob, 'video')
        this.s.video = true
        if (!this.dead) this.notify('save')
      } catch {
        this.message('浏览器空间不足，视频只在本次打开期间可用，请保存视频。')
      }
    }
  }
  async camera() {
    if (!navigator.mediaDevices?.getUserMedia)
      return this.message(
        '浏览器要求 HTTPS 或 localhost 才能开启相机。请使用安全地址重试，当前可手动计分。',
      )
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, frameRate: { ideal: 60 } },
        audio: false,
      })
      if (this.dead) return stream.getTracks().forEach((t) => t.stop())
      this.stream = stream
      this.v.srcObject = stream
      this.memory = {}
      if (this.v.requestVideoFrameCallback) {
        const tick = (_, meta) => {
          if (this.dead || this.stream !== stream) return
          this.decodedFrame = meta.presentedFrames
          this.v.requestVideoFrameCallback(tick)
        }
        this.v.requestVideoFrameCallback(tick)
      }
      await this.v.play()
      if (this.dead) return
      this.resize()
      this.sources()
      if (this.live) {
        this.s.locked = false
        this.action('calibrate')
        this.cx.drawImage(this.v, 0, 0, this.raw.width, this.raw.height)
        this.q = calibrate(this.image()) || this.q
        this.notify('switch')
      } else this.message('固定底线后方机位，拍全四角，再进入球场标定。录像默认静音。')
    } catch {
      this.off()
      this.message('相机不可用，请检查站点权限和设备占用，可重试或手动计分。')
    }
  }
  off() {
    this.resetTracking()
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = null
    this.v.srcObject = null
    if (!this.dead) {
      this.resize()
      this.sources()
      this.notify('switch')
    }
  }
  record() {
    if (!window.MediaRecorder || !this.stream) return toast('浏览器不支持录像，请使用系统相机')
    const chunks = [],
      rec = (this.rec = new MediaRecorder(this.stream))
    rec.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data)
    }
    this.finished = new Promise((resolve) => {
      rec.onstop = async () => {
        const video = new Blob(chunks, { type: rec.mimeType })
        if (this.live) {
          this.recStart = null
          this.sources()
          this.notify('switch')
          if (video.size) {
            try {
              await store(this.s.id, video, 'video')
              this.s.video = true
              this.sources()
              this.notify('save')
              toast('录像已保存在本机')
            } catch {
              download(video, 'CourtVision.' + (video.type.includes('mp4') ? 'mp4' : 'webm'))
            }
          }
        } else if (video.size) {
          this.off()
          await this.open(video)
        } else toast('未录到画面，请重新录制')
        resolve()
      }
    })
    rec.start(1000)
    this.recording = true
    if (this.live) this.s.videoStart = this.time
    else this.recStart = performance.now()
    this.resetTracking()
    this.sources()
    this.notify('switch')
  }
  async stop() {
    if (this.recording) {
      this.s.duration = this.time - (this.s.videoStart ?? 0)
      this.recording = false
      this.rec.stop()
    }
    await this.finished
  }
  pointer(e) {
    const r = this.canvas.getBoundingClientRect(),
      x = (e.clientX - r.left) / r.width,
      y = (e.clientY - r.top) / r.height
    if (this.edit) {
      if (this.drag == null) {
        this.canvas.setPointerCapture(e.pointerId)
        this.drag = this.q
          .map(([a, b], i) => [Math.hypot(a - x, b - y), i])
          .sort((a, b) => a[0] - b[0])[0][1]
      }
      const q = this.q.slice()
      q[this.drag] = [x, y]
      if (valid(q)) this.q = q
    } else if (e.type === 'pointerdown') {
      this.notify('point', plane(this.q).inv(x, y))
    }
  }
  action(a) {
    switch (a) {
      case 'camera':
        return this.camera()
      case 'record':
        return this.record()
      case 'off':
        return this.off()
      case 'stopRec':
        return this.stop()
      case 'download':
        return download(
          this.file,
          'CourtVision-' +
            this.s.id +
            (this.file.type.includes('mp4')
              ? '.mp4'
              : this.file.type.includes('quicktime')
                ? '.mov'
                : '.webm'),
        )
      case 'play':
        this.limit = null
        if (this.time >= this.length) this.seek(0)
        return this.playing(!this.run)
      case 'backframe':
      case 'forward':
        this.playing(false)
        return this.seek(this.time + (a === 'forward' ? 0.04 : -0.04))
      case 'calibrate':
        if (this.file && this.v.readyState < 2) return toast('请等录像画面加载后再标定')
        if (this.file) this.cx.drawImage(this.v, 0, 0, this.raw.width, this.raw.height)
        this.resetTracking()
        this.edit = true
        this.playing(false)
        this.sources()
        this.notify('switch')
        this.message('拖动四角对齐外线，确认后自动追踪。')
        break
      case 'detect': {
        const q = this.picture || this.demo ? calibrate(this.image()) : null
        if (q) {
          this.q = q
          toast('已识别候选边界，请核对四角')
        } else toast('未识别清晰底线，请拖动四角')
        break
      }
      case 'resetQ':
        this.q = defaults()
        break
      case 'lock':
      case 'cancelQ':
        if (this.file && a === 'cancelQ' && !this.s.locked) $('#ball').checked = false
        if (a === 'lock') {
          this.s.q = this.q
          this.s.locked = true
          if (!this.demo) localStorage['q' + this.s.sport] = JSON.stringify(this.q)
          this.notify('save')
        }
        this.q = this.s.q
        this.edit = false
        this.path = []
        this.memory = {}
        this.sources()
        this.message(
          this.live && this.s.locked
            ? '实时判线中 · 点击比分可补记回合。'
            : this.file && this.s.type !== 'train' ? this.replayHint() : '点画面记落点，疑似落地会在画面右上角提示。',
        )
        this.notify('switch')
        break
      case 'align':
        this.offset = this.ref.currentTime - this.time
        this.playing(true)
        break
      case 'removeRef':
        URL.revokeObjectURL(this.ref.src)
        this.ref.pause()
        this.ref.removeAttribute('src')
        $('#compare').hidden = true
        break
    }
  }
  reference(file) {
    this.playing(false)
    this.ref.src = URL.createObjectURL(file)
    $('#compare').hidden = false
    this.message('将两段录像分别定位到击球帧，再点同步。')
  }
  image() {
    return this.cx.getImageData(0, 0, this.raw.width, this.raw.height)
  }
  resetTracking() {
    this.grid?.stop()
    this.grid = null
    this.samples = []
    this.path = []
    this.memory = {}
    this.lastBounce = -10
    this.lastFrame = -1
    this.frameTime = undefined
    if (!this.dead) $('#result').textContent = ''
  }
  refineTrack(times, points) {
    if (this.dead || !this.picture || this.edit || !this.s.locked || (this.s.end && !this.file) ||
        document.hidden || this.time - times[4] > 0.8) return
    if (!refine(this.samples, times, points)) return
    // Replay just the affected window. Never let delayed inference count the
    // same event twice or replace a later score.
    for (let i = 0; i < this.samples.length; i++) {
      const { t, p } = this.samples[i]
      if (!p || t < times[0] || t > times[4] + 0.13) continue
      const path = trajectory(this.samples, i)
      const b = bounce(path, this.q)
      if (!b || this.time - b.t >= 0.95) continue
      // A color detection may be the contact frame. At least two reliable
      // model points on the outgoing flight can confirm its change of slope.
      const supported = path.filter(z => z.t > b.t && z.confidence >= 0.5).length >= 2
      if (b.confidence || supported) this.landing(b, path, true)
    }
    const latest = this.samples.at(-1)
    if (latest && latest.t - times[4] < 0.15) this.path = trajectory(this.samples, this.samples.length - 1)
  }
  track(t) {
    const p = findBall(
      this.image(),
      t - this.path.at(-1)?.t < 0.095 ? this.path.at(-1) : null,
      this.memory,
      this.q,
    )
    if (window.CourtGrid && ((this.live && this.stream && !this.s.end) || (this.file && this.s.type !== 'train')) && this.s.locked &&
        this.s.sport === 'tennis' && !document.hidden) {
      if (!this.grid) {
        this.samples = []
        this.grid = new GridTracker(window.CourtGrid, (ts, ps) => this.refineTrack(ts, ps))
      }
      if (!this.grid.stopped) {
        this.samples.push({ t, p: p && { ...p, t } })
        while (this.samples[0].t < t - 2.25) this.samples.shift()
        const prev = this.samples.at(-2)?.p
        const lost = prev && this.path.length >= 4 &&
          (!p || Math.hypot(p.x - prev.x, p.y - prev.y) > 0.13)
        this.grid.add(t, this.raw, lost, !!p)
      }
    }
    if (!p) {
      if (t - (this.path.at(-1)?.t ?? 0) > 0.16) this.path = []
      return
    }
    if (this.path.length && Math.hypot(this.path.at(-1).x - p.x, this.path.at(-1).y - p.y) > 0.22)
      this.path = []
    this.path.push({ ...p, t })
    this.path = this.path.filter((v) => v.t >= t - 1.45)
    const b = bounce(this.path, this.q)
    if (b) this.landing(b, this.path)
  }
  landing(b, path, assisted = false) {
    if (b.t - this.lastBounce > 0.55) {
      this.lastBounce = b.t
      const pos = plane(this.q).inv(b.x, b.y + b.r),
        status = call(pos, this.s)
      $('#result').textContent = '疑似落地 · ' + status
      if (!this.limit)
        this.notify('candidate', {
          pos, status, t: b.t,
          origin: assisted && !(b.confidence >= 0.5) ? undefined : direction(path, this.q, b),
          ...(assisted ? { model: 'GridTrackNet' } : {}),
        })
    }
  }
  async skeleton(t) {
    this.busy = true
    this.lastPose = t
    try {
      const people = await pose(this.raw)
      if (this.dead || !$('#bones').checked) return
      this.people = people
      const main = people[0]
      this.message(
        main
          ? '画面中 ' +
              people.length +
              ' 人 · 近景膝角 ' +
              (main.knee ?? '—') +
              '° · 肘角 ' +
              (main.elbow ?? '—') +
              '°'
          : '未识别到完整人体，请让全身入镜。',
      )
      if (main) {
        const feet = people
          .filter((p) => p.foot)
          .map((p) => plane(this.q).inv(...p.foot))
          .filter((p) => p.every((v) => v > -0.25 && v < 1.25))
        if (this.s.poses.length < 12000 && !this.s.poses.some((p) => Math.abs(p.t - t) < 0.1))
          this.s.poses.push({ t, knee: main.knee, elbow: main.elbow, feet })
      }
    } catch (e) {
      if (!this.dead) {
        $('#bones').checked = false
        this.message('模型未能运行，请检查模型文件或浏览器的 WebGL 支持。')
        console.error(e)
      }
    } finally {
      this.busy = false
    }
  }
  loop() {
    if (this.dead) return
    this.raf = requestAnimationFrame(() => this.loop())
    const now = performance.now()
    if (this.demo && this.run)
      this.at += Math.min(0.1, (now - (this.last || now)) / 1000) * +$('#rate').value
    this.last = now
    const t = this.time
    if (this.file && this.s.type !== 'train') this.notify('time', t)
    if (this.demo && t >= 9) {
      this.at = 0
      this.path = []
      this.lastBounce = -10
      this.notify('switch')
    }
    if (this.limit && t >= this.limit) {
      this.playing(false)
      this.limit = null
      this.notify('next')
    }
    $('#time').textContent = clock(t)
    if (this.file && this.s.type !== 'train') {
      const stamp = clock(t) + ' / ' + clock(this.length)
      if ($('#elapsed').textContent !== stamp) $('#elapsed').textContent = stamp
    }
    $('#seek').max = this.length
    $('#seek').value = t
    $('#status').textContent = this.edit
      ? '拖动四角'
      : this.demo
        ? '模拟画面'
        : this.recording
          ? '● REC ' + clock(t - (this.s.videoStart ?? 0))
          : this.file
            ? $('#ball').checked ? this.grid?.label || '复盘鹰眼' : '本地录像'
            : this.stream
              ? this.s.locked && $('#ball').checked
                ? '● ' + (this.grid?.label || '实时鹰眼')
                : '相机预览'
              : '手动标记板'
    if (t - this.lastBounce > 1.6) $('#result').textContent = ''
    const ctx = this.ctx,
      w = this.canvas.width,
      h = this.canvas.height
    if (this.file) {
      // Display the actual video. Only overlays depend on canvas readback.
      ctx.clearRect(0, 0, w, h)
      if (this.v.readyState < 2 || !this.v.videoWidth) return
      if (this.edit || $('#ball').checked || $('#bones').checked)
        this.cx.drawImage(this.v, 0, 0, this.raw.width, this.raw.height)
    } else {
      if (this.picture && this.v.readyState >= 2)
        this.cx.drawImage(this.v, 0, 0, this.raw.width, this.raw.height)
      else court(this.cx, this.s, this.demo, t)
      ctx.drawImage(this.raw, 0, 0, w, h)
    }
    if (this.edit || ($('#grid').checked && (this.file ? this.s.locked : this.picture || this.demo)))
      drawCourt(ctx, this.s, this.q, this.edit)
    if (!this.edit && (this.picture || this.demo)) {
      if (
        $('#ball').checked &&
        (!this.file || (this.run && !this.v.seeking && this.v.readyState >= 2)) &&
        Math.abs(t - this.lastFrame) > 0.012 &&
        (!this.picture || ((this.stream && this.decodedFrame) || this.v.currentTime) !== this.frameTime)
      ) {
        this.lastFrame = t
        this.frameTime = (this.stream && this.decodedFrame) || this.v.currentTime
        this.track(t)
      }
      if ($('#bones').checked && !this.busy && Math.abs(t - this.lastPose) > 0.18) this.skeleton(t)
      overlays(ctx, this.q, this.people, this.path.slice(-18))
    }
    const H = plane(this.q)
    const nowAt = this.file ? matchTime(this.s, t) : t
    for (const e of this.file ? this.s.events : this.s.events.slice(-50))
      if (e.pos && (!this.picture || (nowAt >= e.t && nowAt - e.t < 1.8))) {
        const [x, y] = H.at(...e.pos)
        ctx.fillStyle = e.hit === false ? '#ff8654' : '#edff50'
        ctx.beginPath()
        ctx.arc(x * w, y * h, w / 110, 0, 7)
        ctx.fill()
      }
  }
  close() {
    this.dead = true
    clearTimeout(this.loadTimer)
    this.resetTracking()
    cancelAnimationFrame(this.raf)
    if (this.stream) this.off()
    for (const v of [this.v, this.ref]) {
      v.pause()
      if (v.src) URL.revokeObjectURL(v.src)
    }
  }
}
