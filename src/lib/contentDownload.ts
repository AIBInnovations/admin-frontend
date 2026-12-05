// Download a video's or a document's file from the admin panel. The backend
// hands out a short-lived signed link that saves the file under its title, so
// following it starts the download and the page stays where it is.
import { documentsService } from '@/services/documents.service'
import { videosService } from '@/services/videos.service'

/** Follow a link that saves a file (Content-Disposition: attachment). */
function saveFrom(url: string) {
  const a = document.createElement('a')
  a.href = url
  a.rel = 'noopener'
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  a.remove()
}

/** Downloads the video's current file. Throws a message an admin can act on. */
export async function downloadVideoFile(videoId: string): Promise<void> {
  const res = await videosService.getDownloadInfo(videoId)
  if (!res.success) throw new Error(res.message || 'The download link could not be made. Try again.')
  const url = res.data?.current?.download_url
  if (!url) throw new Error('This video has no file to download yet.')
  saveFrom(url)
}

/** Downloads the document's file (an older stored file opens in a new tab). */
export async function downloadDocumentFile(documentId: string): Promise<void> {
  const res = await documentsService.getDownloadUrl(documentId)
  if (!res.success || !res.data?.url) throw new Error(res.message || 'The download link could not be made. Try again.')
  if (res.data.attachment) saveFrom(res.data.url)
  else window.open(res.data.url, '_blank', 'noopener')
}
