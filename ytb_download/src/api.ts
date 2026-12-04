export interface User {
  id: string
  username: string
  avatar: string | null
}

export interface VoiceChannel {
  guildId: string
  guildName: string
  channelId: string
  channelName: string
}

export type SongStatus = 'queued' | 'downloading' | 'ready' | 'error'

export interface Song {
  id: string
  title: string
  artist?: string
  url: string
  requestedBy: string
  duration?: number
  thumbnail?: string
  status: SongStatus
  error?: string
}

export interface MusicSession {
  guildId: string
  voiceChannelId: string
  queue: Song[]
  currentSong: Song | null
  isPlaying: boolean
  isPaused: boolean
}

export interface QueueResponse {
  success: boolean
  message: string
  song: Song
  queue: Song[]
}

export interface StatusResponse {
  session: MusicSession | null
}

const API_BASE = import.meta.env.VITE_API_URL ?? ''

export const loginUrl = `${API_BASE}/auth/discord`

class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers
    }
  })

  const data = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new ApiError(
      data.error ?? `Förfrågan misslyckades (${response.status}).`,
      response.status
    )
  }

  return data as T
}

export async function getMe() {
  try {
    return await request<User>('/api/music/me')
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return null
    }

    throw error
  }
}

export async function getVoiceChannels() {
  const data = await request<{ channels: VoiceChannel[] }>(
    '/api/music/voice'
  )

  return data.channels
}

export async function getStatus(guildId: string) {
  return request<StatusResponse>(
    `/api/music/${encodeURIComponent(guildId)}/status`
  )
}

export async function queueSong(guildId: string, url: string) {
  return request<QueueResponse>(
    `/api/music/${encodeURIComponent(guildId)}/queue`,
    {
      method: 'POST',
      body: JSON.stringify({ url })
    }
  )
}

export async function removeSong(guildId: string, songId: string) {
  return request<{ success: boolean; queue: Song[] }>(
    `/api/music/${encodeURIComponent(guildId)}/queue/${encodeURIComponent(songId)}`,
    { method: 'DELETE' }
  )
}

type Control = 'skip' | 'pause' | 'resume' | 'stop'

export async function control(
  guildId: string,
  action: Control
) {
  return request<{ success: boolean }>(
    `/api/music/${encodeURIComponent(guildId)}/${action}`,
    { method: 'POST' }
  )
}

export async function logout() {
  return request<{ success: boolean }>('/auth/logout', {
    method: 'POST'
  })
}

export interface LibrarySong {
  id: string
  title: string
  artist?: string
  duration?: number
  thumbnail?: string
  url: string
  filePath: string
  downloadedAt: string
}

export interface PlaylistItem {
  id: string
  libraryId?: string
  url: string
  title: string
  artist?: string
  duration?: number
  thumbnail?: string
}

export interface Playlist {
  id: string
  name: string
  ownerId: string
  items: PlaylistItem[]
  createdAt: string
}

export async function getLibrary() {
  const data = await request<{ songs: LibrarySong[] }>('/api/library')

  return data.songs
}

export async function removeLibrarySong(id: string) {
  return request<{ success: boolean }>(
    `/api/library/${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  )
}

export async function queueLibrary(guildId: string, libraryId: string) {
  return request<{ success: boolean; message: string; song: Song }>(
    `/api/music/${encodeURIComponent(guildId)}/library/${encodeURIComponent(libraryId)}`,
    { method: 'POST' }
  )
}

export async function getPlaylists() {
  const data = await request<{ playlists: Playlist[] }>(
    '/api/playlists'
  )

  return data.playlists
}

export async function createPlaylist(name: string) {
  return request<{ playlist: Playlist }>('/api/playlists', {
    method: 'POST',
    body: JSON.stringify({ name })
  })
}

export async function deletePlaylist(id: string) {
  return request<{ success: boolean }>(
    `/api/playlists/${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  )
}

export async function addPlaylistItem(
  playlistId: string,
  input: { url?: string; libraryId?: string }
) {
  return request<{ item: PlaylistItem }>(
    `/api/playlists/${encodeURIComponent(playlistId)}/items`,
    {
      method: 'POST',
      body: JSON.stringify(input)
    }
  )
}

export async function removePlaylistItem(
  playlistId: string,
  itemId: string
) {
  return request<{ success: boolean }>(
    `/api/playlists/${encodeURIComponent(playlistId)}/items/${encodeURIComponent(itemId)}`,
    { method: 'DELETE' }
  )
}

export async function playPlaylist(guildId: string, playlistId: string) {
  return request<{ success: boolean; message: string; songs: Song[] }>(
    `/api/music/${encodeURIComponent(guildId)}/playlists/${encodeURIComponent(playlistId)}`,
    { method: 'POST' }
  )
}
