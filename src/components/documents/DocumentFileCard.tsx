import { useEffect, useState } from 'react'
import { Download, FileText, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { StatusPill } from '@/components/common/detail'
import { downloadDocumentFile } from '@/lib/contentDownload'
import { formatDayTime } from '@/lib/format'
import { documentsService, type Document } from '@/services/documents.service'

interface DocumentFileCardProps {
  documentId: string
  /** Shown until the details arrive (and if they do not). */
  format?: string
  sizeMb?: number | null
  /** Change it to read the file again, e.g. after a new one was uploaded. */
  version?: number
  /** The whole record, once read (the linked book's title, for one). */
  onLoaded?: (document: Document) => void
}

/**
 * The file students get now: its name, size and when it was uploaded, so it is
 * plain whether an upload took. It can be downloaded to check.
 */
export function DocumentFileCard({ documentId, format, sizeMb, version = 0, onLoaded }: DocumentFileCardProps) {
  const [doc, setDoc] = useState<Document | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [downloading, setDownloading] = useState(false)

  useEffect(() => {
    let live = true
    setState('loading')
    documentsService.getById(documentId)
      .then((res) => {
        if (!live) return
        if (!res.success || !res.data) return setState('failed')
        setDoc(res.data)
        setState('ready')
        onLoaded?.(res.data)
      })
      .catch(() => { if (live) setState('failed') })
    return () => { live = false }
    // onLoaded is a notice, not an input
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId, version])

  const current = doc?._id === documentId ? doc : null
  const info = current?.file_info
  const kind = (info?.format ?? current?.file_format ?? format ?? '').toUpperCase()
  const size = info?.size_mb ?? current?.file_size_mb ?? sizeMb
  const uploadedAt = info?.uploaded_at ?? current?.file_updated_at
  const when = uploadedAt
    ? `uploaded ${formatDayTime(uploadedAt)}`
    : state === 'loading' ? 'reading the upload date…' : 'upload date not known'

  const download = async () => {
    setDownloading(true)
    try {
      await downloadDocumentFile(documentId)
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : 'The file could not be downloaded. Try again.')
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div className="flex items-center gap-3 rounded-md border bg-background p-3">
      <FileText aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />
      <div className="min-w-0 flex-1" aria-live="polite">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
          <span className="min-w-0 [overflow-wrap:anywhere]">{info?.name ?? current?.file_name ?? 'Current file'}</span>
          {kind && <StatusPill tone="info">{kind}</StatusPill>}
        </p>
        <p className="text-xs text-muted-foreground">{size ? `${size.toFixed(2)} MB` : 'Unknown size'}, {when}</p>
        {info?.missing && <p className="mt-1 text-xs text-danger">This file is missing from storage, so students cannot open it. Upload it again.</p>}
      </div>
      <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={download} disabled={downloading}>
        {downloading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}Download
      </Button>
    </div>
  )
}
