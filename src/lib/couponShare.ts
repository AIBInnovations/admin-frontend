// What an admin sends a student about a coupon: the message text, the
// WhatsApp and email links, and the lines the coupon picture shows. Written
// for the student (how to use the code), not for the admin.
import { formatDay, formatINR } from '@/lib/format'
import { CouponLike, joinList, targetLines } from '@/lib/couponCopy'
import type { CouponProductType } from '@/services/coupons.service'

/** Where a student types the code: the app (Android) or the website (iPhone buys go there too). */
export const STORE_SITE = 'pgmeessentials.com'
export const HOW_TO_USE = `Enter the code at checkout in the PGME app or on ${STORE_SITE}.`

export type ShareCoupon = CouponLike & { code: string }

const TYPE_FOR_STUDENTS: Record<CouponProductType, string> = {
  package: 'packages',
  session: 'live sessions',
  workshop: 'workshops',
  ebook: 'e-books',
  book: 'printed books',
  form: 'forms',
}

/** "20% off (up to ₹500)" / "₹300 off". */
export function studentDiscount(c: ShareCoupon): string {
  const v = Number(c.discount_value) || 0
  if (c.discount_type === 'percentage') {
    return c.max_discount_cap ? `${v}% off (up to ${formatINR(c.max_discount_cap, { whole: true })})` : `${v}% off`
  }
  return `${formatINR(v, { whole: v % 1 === 0 })} off`
}

/** What the discount is on, one line per product (package tiers each get a line). */
export function studentScopeLines(c: ShareCoupon): string[] {
  if (c.applies_to === 'all') return ['Any PGME purchase']
  if (c.applies_to === 'subject') {
    const names = (c.applicable_subjects || []).map((s) => s.name).filter((n): n is string => !!n)
    return names.length ? [`Everything for ${joinList(names)}`] : []
  }
  if (c.applies_to === 'type') {
    const types = (c.applicable_types || []).map((t) => TYPE_FOR_STUDENTS[t])
    return types.length ? [`All ${joinList(types)}`] : []
  }
  return targetLines(c)
}

/**
 * The rules a student needs to know, in the order they matter.
 * `personal`: the message goes to one chosen student, so a "selected
 * students" rule reads as "your account".
 */
export function studentConditions(c: ShareCoupon, personal = false): string[] {
  const out: string[] = []
  if (c.expiry_at) out.push(`Valid until ${formatDay(c.expiry_at)}`)
  if (c.min_order_value && c.min_order_value > 0) out.push(`On orders of ${formatINR(c.min_order_value, { whole: true })} or more`)
  if (c.per_user_limit != null) out.push(c.per_user_limit === 1 ? '1 use per student' : `Up to ${c.per_user_limit} uses per student`)
  const chosen = (c.applicable_users || []).length
  if (c.customer_scope === 'specific') out.push(personal ? 'Works only on your PGME account' : 'Only for selected students')
  // A total cap only means something to the student when it is lower than
  // the number of students who may use it.
  if (c.max_redemptions != null && !(c.customer_scope === 'specific' && chosen > 0 && c.max_redemptions >= chosen)) {
    out.push(`Limited to the first ${c.max_redemptions} use${c.max_redemptions === 1 ? '' : 's'}`)
  }
  return out
}

export function firstName(name: string | null | undefined): string {
  return String(name || '').trim().split(/\s+/)[0] || ''
}

/** The message text (WhatsApp, email, copy). Plain text, no formatting marks. */
export function buildShareMessage(c: ShareCoupon, opts: { name?: string; personal?: boolean } = {}): string {
  // Product names keep their capitals; "Any PGME purchase" reads lower case mid-sentence.
  const scope = c.applies_to === 'products'
    ? studentScopeLines(c)
    : studentScopeLines(c).map((s) => s.charAt(0).toLowerCase() + s.slice(1))
  const offer =
    scope.length === 0 ? `Get ${studentDiscount(c)}.`
    : scope.length === 1 ? `Get ${studentDiscount(c)} on ${scope[0]}.`
    : `Get ${studentDiscount(c)} on:\n${scope.map((s) => `- ${s}`).join('\n')}`
  const rules = studentConditions(c, opts.personal)
  const parts = [
    opts.name ? `Hi ${opts.name},` : null,
    `PGME coupon code: ${c.code}`,
    offer,
    rules.length ? rules.map((r) => `- ${r}`).join('\n') : null,
    `To use it, enter ${c.code} in the "Coupon code" box at checkout in the PGME app or on ${STORE_SITE}.`,
  ]
  return parts.filter(Boolean).join('\n\n')
}

export function shareSubject(c: ShareCoupon): string {
  return `Your PGME coupon ${c.code}: ${studentDiscount(c)}`
}

/** wa.me link. With a number it opens that chat; without, WhatsApp asks whom to send it to. */
export function whatsappLink(text: string, number?: string | null): string {
  return `https://wa.me/${number || ''}?text=${encodeURIComponent(text)}`
}

export function emailLink(subject: string, body: string, to = ''): string {
  return `mailto:${encodeURIComponent(to).replace(/%40/g, '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

/** "PGME-coupon-PLAN20.png": safe on every OS. */
export function couponFileName(code: string): string {
  return `PGME-coupon-${String(code || 'code').replace(/[^A-Za-z0-9_-]+/g, '-')}.png`
}
