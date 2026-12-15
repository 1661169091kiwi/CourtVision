import { networkInterfaces } from 'node:os'
import { existsSync, mkdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { isIPv4 } from 'node:net'
const adapters = Object.entries(networkInterfaces()).flatMap(([name, ips]) =>
  ips
    .filter(
      (a) =>
        a.family === 'IPv4' &&
        !a.internal &&
        /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address),
    )
    .map((a) => ({ name, ip: a.address })),
)
const host =
  process.env.HOST || adapters.find((a) => /wlan|wi-fi|无线/i.test(a.name))?.ip || adapters[0]?.ip
if (!isIPv4(host) || !adapters.some((a) => a.ip === host))
  throw Error('请连接本地 Wi-Fi，并将 HOST 设置为本机局域网 IPv4 地址')
process.env.HOST = host
process.env.PORT = process.env.PORT || '4443'
if (!process.env.CERT || !process.env.KEY) {
  mkdirSync('.scratch', { recursive: true })
  const cert = (process.env.CERT = '.scratch/court-' + host + '.pem'),
    key = (process.env.KEY = '.scratch/court-' + host + '.key')
  const gitSSL = 'C:/Program Files/Git/usr/bin/openssl.exe'
  if (!existsSync(cert) || !existsSync(key)) {
    const r = spawnSync(
      existsSync(gitSSL) ? gitSSL : 'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-keyout',
        key,
        '-out',
        cert,
        '-days',
        '90',
        '-subj',
        '/CN=' + host,
        '-addext',
        'subjectAltName=IP:' + host,
        '-addext',
        'basicConstraints=critical,CA:FALSE',
      ],
      { encoding: 'utf8', windowsHide: true },
    )
    if (r.status !== 0) throw Error(r.stderr || '需要安装 OpenSSL 或设置 CERT 和 KEY')
  }
  console.log('本地试用证书，设备可能不信任。正式使用请配置设备信任的 CERT 和 KEY。')
}
await import('./server.mjs')
