// The coupon as a picture (PNG) an admin can download or send to students.
// Drawn on a canvas with the panel's own fonts, so it needs no extra library
// and looks like the ticket on the coupon page.
import { discountDetail, discountHeadline } from '@/lib/couponCopy'
import { HOW_TO_USE, ShareCoupon, STORE_SITE, studentConditions, studentScopeLines } from '@/lib/couponShare'

const W = 1200
const H = 630
const SCALE = 2

const COBALT = '#0000C8'
const SKY = '#00BEFA'
const INK = '#0A0E2C'
const MUTED = '#5B6177'
const RULE = '#D5D9E6'
const PAGE = '#EEF1F8'
const CODE_FILL = '#F3F5FF'

const SANS = '"IBM Plex Sans", system-ui, -apple-system, "Segoe UI", sans-serif'
const DISPLAY = '"Bricolage Grotesque", "IBM Plex Sans", system-ui, sans-serif'
const MONO = '"IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace'

type Ctx = CanvasRenderingContext2D

/** Wait for the faces the picture uses (they load on demand per character set). */
async function loadFonts(sample: string) {
  if (typeof document === 'undefined' || !document.fonts) return
  try {
    await Promise.all([
      document.fonts.load(`700 120px ${DISPLAY}`, sample),
      document.fonts.load(`600 60px ${MONO}`, sample),
      document.fonts.load(`400 22px ${SANS}`, sample),
      document.fonts.load(`600 22px ${SANS}`, sample),
    ])
  } catch {
    // A missing face falls back to the system font; the picture still draws.
  }
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function setSpacing(ctx: Ctx, px: number) {
  // letterSpacing is newer than the rest of the canvas API; skip it where missing.
  if ('letterSpacing' in ctx) (ctx as Ctx & { letterSpacing: string }).letterSpacing = `${px}px`
}

/** The largest size (down to `min`) at which `text` fits in `maxWidth`. */
function fitSize(ctx: Ctx, text: string, font: (size: number) => string, maxWidth: number, max: number, min: number): number {
  for (let size = max; size > min; size -= 2) {
    ctx.font = font(size)
    if (ctx.measureText(text).width <= maxWidth) return size
  }
  ctx.font = font(min)
  return min
}

/** Word-wrap into at most `maxLines`; the last line ends in "…" if text was cut. */
function wrap(ctx: Ctx, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ''
  let i = 0
  for (; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i]
    if (ctx.measureText(next).width <= maxWidth || !line) {
      line = next
      continue
    }
    lines.push(line)
    line = words[i]
    if (lines.length === maxLines) break
  }
  if (lines.length < maxLines && line) {
    lines.push(line)
    line = ''
    i = words.length
  }
  const cut = i < words.length || line !== ''
  if (cut && lines.length) {
    let last = lines[lines.length - 1]
    while (last && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1)
    lines[lines.length - 1] = `${last.trimEnd()}…`
  }
  // A single word wider than the line: shorten it.
  return lines.map((l) => {
    if (ctx.measureText(l).width <= maxWidth) return l
    let s = l
    while (s && ctx.measureText(`${s}…`).width > maxWidth) s = s.slice(0, -1)
    return `${s}…`
  })
}

/** The PGME mark (from the favicon), in white and sky for the blue stub. */
function drawMark(ctx: Ctx, x: number, y: number, height: number) {
  const s = height / 454 // the mark is 711 x 454 in favicon units, from (279, 363)
  const X = (v: number) => x + (v - 279) * s
  const Y = (v: number) => y + (v - 363) * s
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(X(279), Y(363), 151 * s, 151 * s)
  ctx.fillRect(X(582), Y(666), 151 * s, 151 * s)
  ctx.fillStyle = SKY
  ctx.fillRect(X(279), Y(666), 151 * s, 151 * s)
  ctx.beginPath()
  ctx.moveTo(X(582), Y(363))
  ctx.lineTo(X(838), Y(363))
  ctx.arc(X(838), Y(514.5), 151.5 * s, -Math.PI / 2, Math.PI / 2)
  ctx.lineTo(X(733), Y(666))
  ctx.lineTo(X(733), Y(514))
  ctx.lineTo(X(582), Y(514))
  ctx.closePath()
  ctx.fill()
}

/** Draw the coupon picture. Resolves to a PNG (2400 x 1260). */
export async function renderCouponImage(c: ShareCoupon): Promise<Blob> {
  const headline = discountHeadline(c)
  const detail = discountDetail(c)
  const scope = studentScopeLines(c)
  const rules = studentConditions(c)
  await loadFonts(`${c.code}${headline}${detail}${scope.join('')}${rules.join('')}${HOW_TO_USE}₹0123456789%`)

  const canvas = document.createElement('canvas')
  canvas.width = W * SCALE
  canvas.height = H * SCALE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('This browser cannot draw the picture.')
  ctx.scale(SCALE, SCALE)
  ctx.textBaseline = 'alphabetic'

  ctx.fillStyle = PAGE
  ctx.fillRect(0, 0, W, H)

  // Ticket
  const X = 48, Y = 48, CW = W - 96, CH = H - 96, R = 28, STUB = 420
  ctx.save()
  ctx.shadowColor = 'rgba(10, 14, 44, 0.14)'
  ctx.shadowBlur = 40
  ctx.shadowOffsetY = 14
  roundRect(ctx, X, Y, CW, CH, R)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
  ctx.restore()

  // Stub: the same cobalt-to-sky sweep as the ticket on the page
  ctx.save()
  roundRect(ctx, X, Y, CW, CH, R)
  ctx.clip()
  const g = ctx.createLinearGradient(X + STUB * 0.15, Y, X + STUB * 0.85, Y + CH)
  g.addColorStop(0, COBALT)
  g.addColorStop(0.5, COBALT)
  g.addColorStop(0.78, '#0A5BE6')
  g.addColorStop(1, '#0A8FF2')
  ctx.fillStyle = g
  ctx.fillRect(X, Y, STUB, CH)
  ctx.restore()

  const sx = X + 44
  drawMark(ctx, sx, Y + 44, 30)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)'
  ctx.font = `600 15px ${SANS}`
  setSpacing(ctx, 2.6)
  ctx.fillText('PGME COUPON', sx + 62, Y + 66)
  setSpacing(ctx, 0)

  const headSize = fitSize(ctx, headline, (s) => `700 ${s}px ${DISPLAY}`, STUB - 88, 150, 56)
  ctx.fillStyle = '#FFFFFF'
  ctx.font = `700 ${headSize}px ${DISPLAY}`
  ctx.fillText(headline, sx, Y + CH - 104)
  ctx.font = `400 28px ${SANS}`
  ctx.fillStyle = 'rgba(255, 255, 255, 0.86)'
  ctx.fillText(wrap(ctx, detail, STUB - 88, 1)[0] || '', sx, Y + CH - 56)

  // Perforation
  ctx.fillStyle = PAGE
  for (const py of [Y, Y + CH]) {
    ctx.beginPath()
    ctx.arc(X + STUB, py, 20, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.save()
  ctx.strokeStyle = RULE
  ctx.lineWidth = 2
  ctx.setLineDash([8, 8])
  ctx.beginPath()
  ctx.moveTo(X + STUB, Y + 32)
  ctx.lineTo(X + STUB, Y + CH - 32)
  ctx.stroke()
  ctx.restore()

  // Body
  const bx = X + STUB + 48
  const bw = X + CW - 48 - bx
  const label = (text: string, y: number) => {
    ctx.fillStyle = MUTED
    ctx.font = `600 14px ${SANS}`
    setSpacing(ctx, 2.2)
    ctx.fillText(text, bx, y)
    setSpacing(ctx, 0)
  }

  label('COUPON CODE', Y + 62)
  const boxY = Y + 80
  const boxH = 100
  ctx.save()
  roundRect(ctx, bx, boxY, bw, boxH, 16)
  ctx.fillStyle = CODE_FILL
  ctx.fill()
  ctx.strokeStyle = COBALT
  ctx.lineWidth = 2.5
  ctx.setLineDash([10, 8])
  ctx.stroke()
  ctx.restore()
  setSpacing(ctx, 3)
  const codeSize = fitSize(ctx, c.code, (s) => `600 ${s}px ${MONO}`, bw - 64, 60, 24)
  ctx.fillStyle = INK
  ctx.font = `600 ${codeSize}px ${MONO}`
  ctx.fillText(c.code, bx + 30, boxY + boxH / 2 + codeSize * 0.36)
  setSpacing(ctx, 0)

  let y = boxY + boxH + 52
  if (scope.length) {
    label('APPLIES TO', y)
    y += 36
    ctx.fillStyle = INK
    ctx.font = `600 24px ${SANS}`
    // Two lines at most; the rest is counted.
    const shown = scope.length > 2 ? [scope[0], `${scope[1]} and ${scope.length - 2} more`] : scope
    const lines = shown.length === 1 ? wrap(ctx, shown[0], bw, 2) : shown.map((s) => wrap(ctx, s, bw, 1)[0])
    for (const l of lines) {
      ctx.fillText(l, bx, y)
      y += 32
    }
    y += 14
  }

  // Rules flow left to right, each after a small cobalt dot; two rows at most.
  if (rules.length) {
    ctx.font = `400 20px ${SANS}`
    let rx = bx
    let row = 0
    for (const rule of rules) {
      const w = ctx.measureText(rule).width + 18
      if (rx > bx && rx + w > bx + bw) {
        row += 1
        rx = bx
        if (row > 1) break
      }
      ctx.fillStyle = COBALT
      ctx.beginPath()
      ctx.arc(rx + 4, y + row * 32 - 7, 4, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = MUTED
      ctx.fillText(wrap(ctx, rule, bx + bw - rx - 18, 1)[0] || '', rx + 16, y + row * 32)
      rx += w + 22
    }
  }

  // How to use it, anchored to the bottom
  const footY = Y + CH - 92
  ctx.save()
  ctx.strokeStyle = RULE
  ctx.lineWidth = 1.5
  ctx.setLineDash([6, 6])
  ctx.beginPath()
  ctx.moveTo(bx, footY)
  ctx.lineTo(bx + bw, footY)
  ctx.stroke()
  ctx.restore()
  ctx.font = `400 19px ${SANS}`
  const foot = wrap(ctx, `Enter the code at checkout in the PGME app or on`, bw, 1)[0] || ''
  ctx.fillStyle = MUTED
  ctx.fillText(foot, bx, footY + 36)
  ctx.fillStyle = COBALT
  ctx.font = `600 19px ${SANS}`
  ctx.fillText(STORE_SITE, bx, footY + 62)

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The picture could not be made.'))), 'image/png')
  })
}
