import axios from 'axios'
import { apiService, ApiResponse } from './api.service'
import { documentMimeType } from '@/lib/documentFile'
import type { ListResponse, BaseListParams, PopulatedRef, DeleteImpactResponse, PublishStatus } from '@/types/api.types'

// Types
export interface LinkedBookRef {
  _id: string
  title: string
  author?: string
  ebook_file_format?: 'pdf' | 'epub' | null
}

export interface Document {
  _id: string
  series_id: (PopulatedRef & { package_id?: string }) | null
  subject_id: PopulatedRef | string | null
  title: string
  description: string
  file_url: string
  file_format: 'pdf' | 'epub' | 'doc' | 'docx' | 'ppt' | 'pptx'
  preview_url: string | null
  thumbnail_url: string | null
  thumbnail_s3_key: string | null
  file_size_mb: number
  page_count: number | null
  is_free: boolean
  display_order: number
  download_count: number
  publish_status: PublishStatus
  /** When set, this document mirrors title/description/cover/file from a Book. */
  source_book_id: LinkedBookRef | string | null
  /** The name the current file was uploaded under, and when. Older files: null. */
  file_name?: string | null
  file_updated_at?: string | null
  /** The file students get now. Only when one document is read by its id. */
  file_info?: DocumentFileInfo
  createdAt: string
  updatedAt: string
}

export interface DocumentFileInfo {
  name: string | null
  format: string | null
  size_mb: number | null
  uploaded_at: string | null
  /** Not in storage any more: students cannot open it. */
  missing: boolean
}

/** An edit whose new file went live, but whose other details were not saved. */
export class DetailsNotSavedError extends Error {}

const reasonOf = (err: unknown, fallback: string) => {
  const e = err as { status?: number; message?: string } | null
  if (e?.status === 429) return 'Too many requests in a short time. Wait a minute and try again.'
  const reason = (e?.message || fallback).trim()
  return /[.!?]$/.test(reason) ? reason : `${reason}.`
}

/** The type the file is sent as: by its name, as browsers do not know every one. */
function mimeTypeOf(file: File): string {
  const type = documentMimeType(file)
  if (!type) throw new Error('This kind of file is not accepted. Choose a PDF, EPUB, Word or PowerPoint file.')
  return type
}

/** Send a file to storage with a signed link. */
async function sendToStorage(url: string, file: File, mimeType: string, onProgress?: (percent: number) => void) {
  try {
    await axios.put(url, file, {
      headers: { 'Content-Type': mimeType },
      onUploadProgress: (e) => {
        if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100))
      },
    })
  } catch (err) {
    const status = axios.isAxiosError(err) ? err.response?.status : undefined
    throw new Error(status
      ? `Storage refused the file (error ${status}). Try again.`
      : 'The file could not be sent to storage. Check your connection and try again.')
  }
}

export interface DocumentFormData {
  title: string
  description?: string
  series_id?: string
  subject_id?: string
  is_free?: boolean
  display_order?: number
  thumbnail_url?: string
  thumbnail_s3_key?: string
  publish_status?: PublishStatus
}

export interface DocumentDownload {
  url: string
  file_name: string
  attachment: boolean
}

/** Payload for creating a Document linked to an existing Book's eBook. */
export interface LinkedDocumentCreateData {
  source_book_id: string
  series_id?: string
  subject_id?: string
  is_free?: boolean
  publish_status?: PublishStatus
}

export interface DocumentsListParams extends BaseListParams {
  /** MongoID, or the literal 'null' sentinel meaning "where series_id IS NULL". */
  series_id?: string
  /** MongoID, or the literal 'null' sentinel meaning "where subject_id IS NULL". */
  subject_id?: string
  file_format?: string
  is_free?: boolean | null
  publish_status?: string | null
}

class DocumentsService {
  private basePath = 'admin/documents'

  private buildQuery(params: Record<string, unknown>): string {
    const query = new URLSearchParams()
    for (const [key, value] of Object.entries(params)) {
      if (value !== null && value !== undefined && value !== '') {
        query.append(key, String(value))
      }
    }
    const str = query.toString()
    return str ? `?${str}` : ''
  }

  /**
   * Get all documents with pagination and filters
   */
  async getAll(params: DocumentsListParams = {}): Promise<ApiResponse<ListResponse<Document>>> {
    const query = this.buildQuery(params as Record<string, unknown>)
    return apiService.get<ListResponse<Document>>(`${this.basePath}${query}`)
  }

  /**
   * Get single document by ID
   */
  async getById(documentId: string): Promise<ApiResponse<Document>> {
    const response = await apiService.get<{ document: Document }>(`${this.basePath}/${documentId}`)
    if (response.success && response.data) {
      return { ...response, data: response.data.document }
    }
    return response as unknown as ApiResponse<Document>
  }

  /**
   * A link to the document's file. `attachment`: the link saves the file
   * (signed S3); otherwise it opens in the browser (older stored files).
   */
  async getDownloadUrl(documentId: string): Promise<ApiResponse<DocumentDownload>> {
    return apiService.get<DocumentDownload>(`${this.basePath}/${documentId}/download-url`)
  }

  /**
   * Upload new document via presigned S3 URL (3-step flow):
   * 1. Get presigned upload URL from backend
   * 2. PUT file directly to S3
   * 3. Confirm upload with backend to create DB record
   */
  async upload(
    data: DocumentFormData,
    file: File,
    onProgress?: (percent: number) => void,
  ): Promise<ApiResponse<any>> {
    const mimeType = mimeTypeOf(file)

    // Step 1: Get presigned upload URL
    const urlRes = await apiService.post<{ uploadUrl: string; s3Key: string }>(
      `${this.basePath}/upload-url`,
      { mimeType },
    )
    if (!urlRes.success || !urlRes.data) {
      throw new Error(urlRes.message || 'Failed to get upload URL')
    }
    const { uploadUrl, s3Key } = urlRes.data

    // Step 2: Upload directly to S3 (raw axios, no auth header)
    await sendToStorage(uploadUrl, file, mimeType, onProgress)

    // Step 3: Confirm upload with backend
    return apiService.post<any>(`${this.basePath}/confirm-upload`, {
      s3Key,
      title: data.title,
      description: data.description || '',
      series_id: data.series_id || undefined,
      subject_id: data.subject_id || undefined,
      is_free: data.is_free,
      fileSize: file.size,
      fileName: file.name,
      mimeType,
      thumbnail_url: data.thumbnail_url,
      thumbnail_s3_key: data.thumbnail_s3_key,
    })
  }

  /**
   * Create a Document linked to an existing Book's eBook file. No upload —
   * the backend mirrors title/description/cover/file from the Book and
   * keeps them in sync as the Book is updated.
   */
  async createLinked(data: LinkedDocumentCreateData): Promise<ApiResponse<{ document_id: string; file_url: string; file_size_mb: number; source_book_id: string }>> {
    return apiService.post(`${this.basePath}/confirm-upload`, {
      source_book_id: data.source_book_id,
      series_id: data.series_id || undefined,
      subject_id: data.subject_id || undefined,
      is_free: data.is_free,
    })
  }

  /**
   * Get presigned URL for document thumbnail upload
   */
  async getThumbnailUploadUrl(mimeType: string): Promise<ApiResponse<{ uploadUrl: string; s3Key: string; thumbnailUrl: string }>> {
    return apiService.post<{ uploadUrl: string; s3Key: string; thumbnailUrl: string }>(
      `${this.basePath}/thumbnail-upload-url`,
      { mimeType },
    )
  }

  /**
   * Replace an existing document's underlying file via presigned S3 URL (3-step):
   * 1. Get presigned upload URL (documents.update permission)
   * 2. PUT new file directly to S3
   * 3. Confirm the checked replacement against the version that was live at upload start.
   */
  async replaceFile(
    documentId: string,
    file: File,
    onProgress?: (percent: number) => void,
  ): Promise<ApiResponse<{ document_id: string; file_url: string; file_size_mb: number; file_format: string }>> {
    const mimeType = mimeTypeOf(file)

    // Step 1: presigned URL
    const urlRes = await apiService.post<{ uploadUrl: string; s3Key: string; fileRevision?: string | null }>(
      `${this.basePath}/file-replace-upload-url`,
      { documentId, mimeType },
    )
    if (!urlRes.success || !urlRes.data) {
      throw new Error(urlRes.message || 'Failed to get upload URL')
    }
    const { uploadUrl, s3Key, fileRevision } = urlRes.data

    // Step 2: upload to S3
    await sendToStorage(uploadUrl, file, mimeType, onProgress)

    // Step 3: confirm replacement
    return apiService.post(`${this.basePath}/${documentId}/file-replace`, {
      s3Key,
      fileSize: file.size,
      fileName: file.name,
      mimeType,
      expectedRevision: fileRevision,
    }, { timeout: 120000 })
  }

  /**
   * Save an edit. A new file goes first: it is the step that can be refused,
   * and then nothing is saved, rather than half of it. If the details fail
   * after the file went live, DetailsNotSavedError says so.
   */
  async saveEdit(
    documentId: string,
    data: Partial<DocumentFormData>,
    file?: File,
    onProgress?: (percent: number) => void,
  ): Promise<void> {
    if (file) {
      try {
        const res = await this.replaceFile(documentId, file, onProgress)
        if (!res.success) throw new Error(res.message || 'The server did not accept the file.')
      } catch (err) {
        const reason = reasonOf(err, 'Something went wrong.')
        // Timed out: the server may still finish it
        if ((err as { status?: number })?.status === 408) {
          throw new Error(`${reason} Nothing else was saved. Check the current file above before you try again.`)
        }
        throw new Error(`The file was not replaced, and nothing else was saved. ${reason}`)
      }
    }
    try {
      const res = await this.update(documentId, data)
      if (!res.success) throw new Error(res.message || 'The details were not saved.')
    } catch (err) {
      if (!file) throw err
      throw new DetailsNotSavedError(`The new file is live, but the other details were not saved. ${reasonOf(err, 'Something went wrong.')} Try again; the file does not need uploading twice.`)
    }
  }

  /**
   * Update document metadata (JSON)
   */
  async update(documentId: string, data: Partial<DocumentFormData>): Promise<ApiResponse<Document>> {
    const response = await apiService.put<{ document: Document }>(`${this.basePath}/${documentId}`, data)
    if (response.success && response.data) {
      return { ...response, data: response.data.document }
    }
    return response as unknown as ApiResponse<Document>
  }

  /**
   * Get delete impact — checks what depends on this entity before deletion
   */
  async getDeleteImpact(documentId: string): Promise<ApiResponse<DeleteImpactResponse>> {
    return apiService.get<DeleteImpactResponse>(`${this.basePath}/${documentId}/delete-impact`)
  }

  /**
   * Archive document (soft delete)
   */
  async archive(documentId: string): Promise<ApiResponse<void>> {
    return apiService.patch<void>(`${this.basePath}/${documentId}/archive`, {})
  }

  /**
   * Delete document (permanent - only works on archived items)
   */
  async delete(documentId: string): Promise<ApiResponse<void>> {
    return apiService.delete<void>(`${this.basePath}/${documentId}`)
  }

  /**
   * Bulk reorder documents — sends full ordered list, rewrites display_order as 1..N
   */
  async reorder(orderedIds: string[]): Promise<ApiResponse<void>> {
    return apiService.patch<void>(`${this.basePath}/reorder`, { ordered_ids: orderedIds })
  }
}

export const documentsService = new DocumentsService()
