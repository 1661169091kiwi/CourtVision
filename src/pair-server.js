import { WebSocketServer } from 'ws'
import { randomInt } from 'node:crypto'

// One controller per court. No video or stored records leave the camera.
export function attachRooms(server) {
  const rooms = new Map()
  const sockets = new WebSocketServer({
    server,
    path: '/pair',
    maxPayload: 2048,
    verifyClient: ({ origin, req }) =>
      origin === (req.socket.encrypted ? 'https://' : 'http://') + req.headers.host,
  })
  sockets.on('connection', (client) => {
    const timer = setTimeout(() => client.close(), 10000)
    client.once('message', (data) => {
      clearTimeout(timer)
      const cmd = data.toString()
      if (cmd === 'host') {
        let id
        do {
          id = String(randomInt(10000000, 100000000))
        } while (rooms.has(id))
        const pair = { host: client }
        rooms.set(id, pair)
        client.send('room:' + id)
        client.on('close', () => {
          rooms.delete(id)
          pair.guest?.close()
        })
        client.on('message', (data) => {
          if (pair.guest?.readyState === 1) pair.guest.send(data.toString())
        })
      } else {
        const pair = rooms.get(cmd)
        if (!pair || pair.guest) return client.close(1008)
        pair.guest = client
        pair.host.send('connected')
        client.on('message', (data) => {
          const msg = data.toString()
          if (/^(win:[01]|undo|bookmark|fault)$/.test(msg) && pair.host.readyState === 1)
            pair.host.send(msg)
        })
        client.on('close', () => {
          pair.guest = null
          if (pair.host.readyState === 1) pair.host.send('disconnected')
        })
      }
    })
  })
}
