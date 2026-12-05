import { getSupabaseClient } from '../data/supabaseClient'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

const supabase =
  supabaseUrl && supabaseAnonKey
    ? getSupabaseClient(supabaseUrl, supabaseAnonKey)
    : null

const BUCKET_NAME = 'exercise video'

export async function uploadVideo(
  file: Blob,
  fileName: string,
  sessionId: string,
): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured.')

  const filePath = `${sessionId}/${fileName}`
  const { error } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(filePath, file, {
      contentType: file.type || 'video/webm',
      upsert: false,
    })

  if (error) throw error
  // Persist the object path. Never persist an expiring signed URL.
  return filePath
}

export async function getVideoUrl(filePath: string): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured.')

  const { data, error } = await supabase.storage
    .from(BUCKET_NAME)
    .createSignedUrl(filePath, 600)

  if (error) throw error
  return data.signedUrl
}

export async function deleteVideo(filePath: string): Promise<boolean> {
  if (!supabase) return false

  const { error } = await supabase.storage.from(BUCKET_NAME).remove([filePath])
  if (error) {
    console.error('Failed to delete video:', error)
    return false
  }
  return true
}

export function generateVideoFileName(_sessionId: string, timestamp: number): string {
  const date = new Date(timestamp)
  const formattedDate = date.toISOString().replace(/[:.]/g, '-').slice(0, -5)
  return `session-${formattedDate}.webm`
}
