// Generates resources/icon.png (256px) and resources/tray.png (32px) with no dependencies.
// Design: dark rounded square, a teal progress ring (3/4 full) and a checkmark.
import { writeFileSync, mkdirSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

function crc32(buf) {
  let c, crc = 0xffffffff
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return (crc ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
function png(size, px) {
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
const clamp = (v) => Math.max(0, Math.min(1, v))
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))
  return Math.hypot(px - ax - t * dx, py - ay - t * dy)
}
function render(size, withBg) {
  const px = Buffer.alloc(size * size * 4)
  const s = size / 256
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const X = (x + 0.5) / s, Y = (y + 0.5) / s // 256-space coords
    let r = 0, g = 0, b = 0, a = 0
    const over = (cr, cg, cb, ca) => { const na = ca + a * (1 - ca); if (na > 0) { r = (cr * ca + r * a * (1 - ca)) / na; g = (cg * ca + g * a * (1 - ca)) / na; b = (cb * ca + b * a * (1 - ca)) / na } a = na }
    const aa = 1 / s
    if (withBg) { // rounded square
      const q = Math.max(Math.abs(X - 128) - 128 + 48, Math.abs(Y - 128) - 128 + 48)
      const d = Math.hypot(Math.max(Math.abs(X - 128) - 80, 0), Math.max(Math.abs(Y - 128) - 80, 0)) + Math.min(q, 0) - 48
      over(22, 27, 34, clamp(0.5 - d / aa))
    }
    const dc = Math.hypot(X - 128, Y - 128)
    const ringD = Math.abs(dc - 82) - 14
    let ang = Math.atan2(X - 128, -(Y - 128)); if (ang < 0) ang += 2 * Math.PI
    const onArc = ang <= Math.PI * 1.5
    if (!onArc) over(60, 70, 82, clamp(0.5 - ringD / aa))
    else over(79, 209, 197, clamp(0.5 - ringD / aa))
    const chk = Math.min(segDist(X, Y, 92, 132, 118, 158), segDist(X, Y, 118, 158, 168, 104)) - 13
    over(230, 237, 243, clamp(0.5 - chk / aa))
    const i = (y * size + x) * 4
    px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = Math.round(a * 255)
  }
  return png(size, px)
}
mkdirSync('resources', { recursive: true })
writeFileSync('resources/icon.png', render(256, true))
writeFileSync('resources/tray.png', render(32, true))
console.log('icons written')
