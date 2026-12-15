import { $, btn, dialog, esc, field, modal, toast } from './ui.js'
import { score } from './game.js'
function connect(cmd, receive) {
  const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/pair')
  ws.onopen = () => ws.send(cmd)
  ws.onmessage = (e) => receive(e.data)
  return ws
}
export function host(s, dispatch) {
  const ws = connect('host', (msg) => {
    if (msg.startsWith('room:')) {
      link.id = msg.slice(5)
      link.show()
    } else if (msg === 'connected') {
      toast('计分端已连接')
      dialog.close()
      link.publish()
    } else if (msg === 'disconnected') toast('计分端已离线')
    else if (!s.end) dispatch(...msg.split(':'))
  })
  ws.onclose = () => {
    link.closed = true
    toast('场边连接已关闭，请确认已启动配套服务')
  }
  const link = {
    show() {
      modal(
        '连接计分端',
        '<p>另一台设备打开同一服务，在设置中选择「加入计分」。只有持码者可以查看选手姓名和操作比分。</p><h1>' +
          link.id +
          '</h1>' +
          btn('unpair', '关闭连接', 'X'),
      )
    },
    close() {
      ws.onclose = null
      ws.close()
    },
    publish() {
      if (ws.readyState !== 1) return
      const g = score(s)
      ws.send(
        JSON.stringify({
          names: s.names,
          score: g.display,
          server: g.server,
          done: g.done,
          tennis: s.sport === 'tennis',
          games: g.games,
          second: g.second,
        }),
      )
    },
  }
  return link
}
export function join() {
  modal(
    '加入计分',
    field('code', '场边配对码', '', 'required inputmode="numeric" pattern="[0-9]{8}"'),
    () => {
      const ws = connect($('#code').value, (msg) => {
        const g = JSON.parse(msg)
        modal(
          '场边计分',
          '<div class="pair">' +
            g.names
              .map(
                (n, i) =>
                  '<button type="button" class="player gl-block" data-remote="win:' +
                  i +
                  '"><b>' +
                  esc(n) +
                  '</b><strong>' +
                  esc(g.score[i]) +
                  '</strong><small>' +
                  (g.tennis ? esc(g.games[i]) + ' 局 ' : '') +
                  (i === g.server ? '发球' : '') +
                  '</small></button>',
              )
              .join('') +
            '</div>' +
            (g.done
              ? '<p>比赛结束</p>'
              : g.tennis
                ? '<button type="button" class="gl-btn gl-btn-fill" data-remote="fault">' +
                  (g.second ? '二发失误' : '一发失误') +
                  '</button>'
                : '') +
            '<button type="button" class="gl-btn gl-btn-fill" data-remote="undo">撤销</button>',
        )
        dialog
          .querySelectorAll('[data-remote]')
          .forEach((b) => (b.onclick = () => ws.send(b.dataset.remote)))
      })
      ws.onclose = () => {
        dialog.close()
        toast('连接中断或配对码无效')
      }
      dialog.addEventListener(
        'close',
        () => {
          ws.onclose = null
          ws.close()
        },
        { once: true },
      )
      modal('正在连接', '<p>等待场边设备同步比分…</p>')
    },
    '连接',
  )
}
