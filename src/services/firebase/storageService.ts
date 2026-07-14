import { auth, storage } from '../../config/firebase'
import { deleteObject, getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage'

export const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024

export type UploadedImageAsset = {
  imageUrl: string
  imagePath: string
  imageWidth: number
  imageHeight: number
  imageMimeType: string
  imageSizeBytes: number
}

function requireUid() {
  const uid = auth.currentUser?.uid
  if (!uid) throw new Error('You must be authenticated.')
  return uid
}

function sanitizeFileName(fileName: string) {
  const safe = fileName
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
  return safe || 'upload'
}

async function getImageDimensions(file: Blob) {
  const objectUrl = URL.createObjectURL(file)
  try {
    const image = new Image()
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('Failed to read image dimensions.'))
      image.src = objectUrl
    })
    return { width: image.naturalWidth, height: image.naturalHeight }
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

async function maybeCompressImage(file: File): Promise<Blob> {
  const isCompressible = file.type === 'image/jpeg' || file.type === 'image/png' || file.type === 'image/webp'
  if (!isCompressible) return file

  const originalDimensions = await getImageDimensions(file)
  const needsResize = originalDimensions.width > 1600 || originalDimensions.height > 1600
  const needsCompression = file.size > 1.5 * 1024 * 1024
  if (!needsResize && !needsCompression) return file

  const imageUrl = URL.createObjectURL(file)
  try {
    const image = new Image()
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('Failed to decode image for compression.'))
      image.src = imageUrl
    })

    const maxDimension = 1600
    const ratio = Math.min(1, maxDimension / image.naturalWidth, maxDimension / image.naturalHeight)
    const targetWidth = Math.max(1, Math.round(image.naturalWidth * ratio))
    const targetHeight = Math.max(1, Math.round(image.naturalHeight * ratio))

    const canvas = document.createElement('canvas')
    canvas.width = targetWidth
    canvas.height = targetHeight

    const context = canvas.getContext('2d')
    if (!context) throw new Error('Image compression failed (canvas context unavailable).')

    context.drawImage(image, 0, 0, targetWidth, targetHeight)

    const outputBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => {
        if (!blob) {
          reject(new Error('Image compression failed.'))
          return
        }
        resolve(blob)
      }, file.type, 0.8)
    })

    return outputBlob
  } finally {
    URL.revokeObjectURL(imageUrl)
  }
}

export function validateImageFile(file: File) {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
    throw new Error('Unsupported format. Please use JPEG, PNG, WebP, or GIF.')
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error('Image is too large. Maximum size is 8 MB.')
  }
}

export async function uploadImageToUserPath(file: File, onProgress?: (percent: number) => void): Promise<UploadedImageAsset> {
  const uid = requireUid()
  validateImageFile(file)

  const processedBlob = file.type === 'image/gif' ? file : await maybeCompressImage(file)
  const dimensions = await getImageDimensions(processedBlob)

  const fileName = sanitizeFileName(file.name)
  const filePath = `users/${uid}/uploads/${Date.now()}-${fileName}`
  const storageRef = ref(storage, filePath)

  const uploadTask = uploadBytesResumable(storageRef, processedBlob, {
    contentType: file.type
  })

  await new Promise<void>((resolve, reject) => {
    uploadTask.on(
      'state_changed',
      snapshot => {
        const progress = snapshot.totalBytes > 0 ? (snapshot.bytesTransferred / snapshot.totalBytes) * 100 : 0
        if (onProgress) onProgress(Math.max(0, Math.min(100, progress)))
      },
      error => reject(error),
      () => resolve()
    )
  })

  const imageUrl = await getDownloadURL(uploadTask.snapshot.ref)

  return {
    imageUrl,
    imagePath: filePath,
    imageWidth: dimensions.width,
    imageHeight: dimensions.height,
    imageMimeType: file.type,
    imageSizeBytes: processedBlob.size
  }
}

export async function deleteStorageObjectByPath(path: string) {
  if (!path) return
  try {
    await deleteObject(ref(storage, path))
  } catch (error) {
    console.warn('Failed to delete storage object', path, error)
  }
}

export async function deleteStorageObjectsByPaths(paths: string[]) {
  const uniquePaths = Array.from(new Set(paths.filter(Boolean)))
  await Promise.all(uniquePaths.map(path => deleteStorageObjectByPath(path)))
}
