export type SongStatus =
  | 'queued'
  | 'downloading'
  | 'ready'
  | 'error';

export interface Song {
  id: string;
  title: string;
  artist?: string;
  url: string;
  requestedBy: string;
  duration?: number;
  thumbnail?: string;
  filePath?: string;
  status: SongStatus;
  error?: string;
}

export interface MusicSession {
  guildId: string;
  voiceChannelId: string;
  queue: Song[];
  currentSong: Song | null;
  isPlaying: boolean;
  isPaused: boolean;
}
