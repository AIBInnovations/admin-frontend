// What kind of file a chapter upload is. The name decides, not the type the
// browser reports: some report none for an .epub, and the server refuses a
// file sent as something it is not.

const TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  epub: 'application/epub+zip',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
}

export const DOCUMENT_ACCEPT = Object.keys(TYPES).map((ext) => `.${ext}`).join(',')

/** The type to send the file as, or null when it is not a document. */
export function documentMimeType(file: Pick<File, 'name' | 'type'>): string | null {
  const ext = /\.([^.]+)$/.exec(file.name.trim())?.[1].toLowerCase()
  if (ext && TYPES[ext]) return TYPES[ext]
  return Object.values(TYPES).includes(file.type) ? file.type : null
}

/** Why this file cannot be uploaded, or null when it can. */
export function documentFileProblem(file: Pick<File, 'name' | 'type' | 'size'>): string | null {
  if (file.size === 0) return 'This file is empty. Choose another one.'
  if (!documentMimeType(file)) return 'This kind of file is not accepted. Choose a PDF, EPUB, Word or PowerPoint file.'
  return null
}
