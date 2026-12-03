import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { AlertTriangle, Copy, Download, Image as ImageIcon, Loader2, Mail, MessageCircle, Share2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { whatsappNumber } from '@/components/careers/lib'
import {
  buildShareMessage,
  couponFileName,
  emailLink,
  firstName,
  ShareCoupon,
  shareSubject,
  whatsappLink,
} from '@/lib/couponShare'
import type { CouponApplicableUser } from '@/services/coupons.service'
import { renderCouponImage } from './couponImage'
import type { CouponState } from './CouponTicket'

const NOT_LIVE: Partial<Record<CouponState, string>> = {
  paused: 'This coupon is paused, so students cannot use it yet. Make it live before you share it.',
  expired: 'This coupon has expired, so students cannot use it any more.',
  used_up: 'This coupon has reached its total limit, so students cannot use it any more.',
}

function canShareFiles(): boolean {
  try {
    return typeof navigator !== 'undefined' && typeof navigator.canShare === 'function'
      && navigator.canShare({ files: [new File([''], 'coupon.png', { type: 'image/png' })] })
  } catch {
    return false
  }
}

const canCopyImage = () => typeof window !== 'undefined' && 'ClipboardItem' in window && !!navigator.clipboard?.write

async function copyText(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(done)
  } catch {
    toast.error('Could not copy. Select the text and copy it yourself.')
  }
}

/**
 * Everything the share menu, the download button and the share section use,
 * made once per coupon so the picture is drawn only once.
 */
export function useCouponShare(coupon: ShareCoupon | null) {
  const message = useMemo(() => (coupon ? buildShareMessage(coupon) : ''), [coupon])
  const image = useRef<{ key: ShareCoupon; promise: Promise<Blob> } | null>(null)
  const [support] = useState(() => ({ files: canShareFiles(), copyImage: canCopyImage() }))

  const getImage = useCallback((): Promise<Blob> => {
    if (!coupon) return Promise.reject(new Error('No coupon'))
    if (image.current?.key !== coupon) {
      const promise = renderCouponImage(coupon)
      image.current = { key: coupon, promise }
      // A failed drawing is not kept, so the next click tries again.
      promise.catch(() => { if (image.current?.promise === promise) image.current = null })
    }
    return image.current.promise
  }, [coupon])

  const download = useCallback(async () => {
    if (!coupon) return
    try {
      const blob = await getImage()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = couponFileName(coupon.code)
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
      toast.success('Picture downloaded')
    } catch (e: any) {
      toast.error(e?.message || 'Could not make the picture')
    }
  }, [coupon, getImage])

  const copyImage = useCallback(async () => {
    try {
      // Safari needs the clipboard call inside the click, so the picture is passed as a promise.
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': getImage() })])
      toast.success('Picture copied. Paste it into a WhatsApp chat or an email.')
    } catch {
      toast.error('Could not copy the picture. Download it instead.')
    }
  }, [getImage])

  const sharePicture = useCallback(async () => {
    if (!coupon) return
    try {
      const blob = await getImage()
      const file = new File([blob], couponFileName(coupon.code), { type: 'image/png' })
      await navigator.share({ files: [file], text: message })
    } catch (e: any) {
      if (e?.name !== 'AbortError') toast.error('Could not open sharing. Download the picture instead.')
    }
  }, [coupon, getImage, message])

  return {
    coupon,
    message,
    whatsapp: whatsappLink(message),
    email: coupon ? emailLink(shareSubject(coupon), message) : '',
    copyMessage: () => copyText(message, 'Message copied'),
    copyCode: () => (coupon ? copyText(coupon.code, `${coupon.code} copied`) : undefined),
    getImage,
    download,
    copyImage: support.copyImage ? copyImage : null,
    sharePicture: support.files ? sharePicture : null,
  }
}

export type CouponShareApi = ReturnType<typeof useCouponShare>

/** Header "Share" button: every way to send the coupon, one click each. */
export function CouponShareMenu({ share }: { share: CouponShareApi }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline">
          <Share2 className="mr-2 h-4 w-4" aria-hidden="true" />Share
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuItem asChild>
          <a href={share.whatsapp} target="_blank" rel="noopener noreferrer">
            <MessageCircle className="mr-2 h-4 w-4" aria-hidden="true" />Send on WhatsApp
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={share.email}>
            <Mail className="mr-2 h-4 w-4" aria-hidden="true" />Send by email
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={share.copyMessage}>
          <Copy className="mr-2 h-4 w-4" aria-hidden="true" />Copy message
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={share.copyCode}>
          <Copy className="mr-2 h-4 w-4" aria-hidden="true" />Copy code only
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {share.copyImage && (
          <DropdownMenuItem onSelect={share.copyImage}>
            <ImageIcon className="mr-2 h-4 w-4" aria-hidden="true" />Copy picture
          </DropdownMenuItem>
        )}
        {share.sharePicture && (
          <DropdownMenuItem onSelect={share.sharePicture}>
            <Share2 className="mr-2 h-4 w-4" aria-hidden="true" />Share picture…
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={share.download}>
          <Download className="mr-2 h-4 w-4" aria-hidden="true" />Download picture
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Header "Download" button: saves the coupon picture (PNG). */
export function CouponDownloadButton({ share }: { share: CouponShareApi }) {
  const [busy, setBusy] = useState(false)
  return (
    <Button
      variant="outline"
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        await share.download()
        setBusy(false)
      }}
    >
      {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="mr-2 h-4 w-4" aria-hidden="true" />}
      Download
    </Button>
  )
}

/** The picture as it will be downloaded, drawn once and shown in the page. */
function PicturePreview({ share }: { share: CouponShareApi }) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const { getImage } = share
  useEffect(() => {
    let cancelled = false
    let made: string | null = null
    setFailed(false)
    getImage()
      .then((blob) => {
        if (cancelled) return
        made = URL.createObjectURL(blob)
        setUrl(made)
      })
      .catch(() => { if (!cancelled) setFailed(true) })
    return () => {
      cancelled = true
      if (made) URL.revokeObjectURL(made)
    }
  }, [getImage])

  return (
    <div className="overflow-hidden rounded-lg border bg-muted/40" style={{ aspectRatio: '1200 / 630' }}>
      {url ? (
        <img src={url} alt={`Coupon picture for ${share.coupon?.code ?? ''}`} className="h-full w-full object-contain" />
      ) : failed ? (
        <p className="flex h-full items-center justify-center p-4 text-center text-sm text-muted-foreground">The preview could not be drawn. Download still tries again.</p>
      ) : (
        <p className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground" aria-live="polite">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Drawing the picture…
        </p>
      )}
    </div>
  )
}

/**
 * "Share with students": the exact message and picture students get, the
 * buttons to send them, and (for a coupon limited to chosen students) a
 * WhatsApp or email button for each of those students.
 */
export function CouponSharePanel({ share, state, students }: { share: CouponShareApi; state: CouponState; students: CouponApplicableUser[] }) {
  const coupon = share.coupon
  if (!coupon) return null
  const warning = NOT_LIVE[state]
  const personal = (s: CouponApplicableUser) => buildShareMessage(coupon, { name: firstName(s.name), personal: true })

  return (
    <section id="share" className="scroll-mt-6 overflow-hidden rounded-xl border bg-card shadow-card" aria-labelledby="share-title">
      <header className="border-b px-5 py-4">
        <h2 id="share-title" className="text-[15px] font-semibold">Share with students</h2>
        <p className="text-sm text-muted-foreground">Send the code on WhatsApp or by email, or download it as a picture.</p>
      </header>

      {warning && (
        <p className="flex items-start gap-2 border-b bg-warning-soft px-5 py-3 text-sm text-warning">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{warning}
        </p>
      )}

      <div className="grid gap-6 p-5 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-3">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Message</h3>
          <pre className="max-h-72 flex-1 overflow-auto whitespace-pre-wrap rounded-lg border bg-muted/40 p-4 font-sans text-sm leading-relaxed text-foreground">{share.message}</pre>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm">
              <a href={share.whatsapp} target="_blank" rel="noopener noreferrer"><MessageCircle className="mr-2 h-4 w-4" aria-hidden="true" />Send on WhatsApp</a>
            </Button>
            <Button asChild size="sm" variant="outline">
              <a href={share.email}><Mail className="mr-2 h-4 w-4" aria-hidden="true" />Send by email</a>
            </Button>
            <Button size="sm" variant="outline" onClick={share.copyMessage}><Copy className="mr-2 h-4 w-4" aria-hidden="true" />Copy message</Button>
            <Button size="sm" variant="ghost" onClick={share.copyCode}><Copy className="mr-2 h-4 w-4" aria-hidden="true" />Copy code</Button>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Picture</h3>
          <PicturePreview share={share} />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={share.download}><Download className="mr-2 h-4 w-4" aria-hidden="true" />Download picture</Button>
            {share.copyImage && (
              <Button size="sm" variant="outline" onClick={share.copyImage}><ImageIcon className="mr-2 h-4 w-4" aria-hidden="true" />Copy picture</Button>
            )}
            {share.sharePicture && (
              <Button size="sm" variant="ghost" onClick={share.sharePicture}><Share2 className="mr-2 h-4 w-4" aria-hidden="true" />Share picture…</Button>
            )}
          </div>
        </div>
      </div>

      {coupon.customer_scope === 'specific' && students.length > 0 && (
        <div className="border-t">
          <div className="px-5 pt-4">
            <h3 className="text-sm font-semibold">Send to the chosen students</h3>
            <p className="text-sm text-muted-foreground">Only these students can use this code. Each message greets the student by name.</p>
          </div>
          <ul className="max-h-96 divide-y divide-border overflow-auto px-5 py-2">
            {students.map((s) => {
              const number = whatsappNumber(s.phone_number)
              const text = personal(s)
              return (
                <li key={s._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      {s.name || 'Student'}
                      {s.student_id && <span className="ml-2 font-mono text-xs text-muted-foreground">{s.student_id}</span>}
                    </p>
                    <p className="text-xs text-muted-foreground">{[s.phone_number, s.email].filter(Boolean).join(' · ') || 'No phone number or email on file'}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    {number && (
                      <Button asChild size="sm" variant="outline">
                        <a href={whatsappLink(text, number)} target="_blank" rel="noopener noreferrer" aria-label={`Send ${coupon.code} to ${s.name || 'this student'} on WhatsApp`}>
                          <MessageCircle className="mr-2 h-4 w-4" aria-hidden="true" />WhatsApp
                        </a>
                      </Button>
                    )}
                    {s.email && (
                      <Button asChild size="sm" variant="ghost">
                        <a href={emailLink(shareSubject(coupon), text, s.email)} aria-label={`Email ${coupon.code} to ${s.name || 'this student'}`}>
                          <Mail className="mr-2 h-4 w-4" aria-hidden="true" />Email
                        </a>
                      </Button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </section>
  )
}
