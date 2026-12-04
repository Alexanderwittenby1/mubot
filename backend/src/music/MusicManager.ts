import {
  AudioPlayerStatus,
  StreamType,
  VoiceConnectionStatus,
  createAudioPlayer,
  createAudioResource,
  entersState,
  joinVoiceChannel,
  type AudioPlayer,
  type VoiceConnection
} from '@discordjs/voice';

import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';

import { discordClient } from '../discord/bot.js';
import { downloadSong } from './downloader.js';
import { libraryStore } from '../library/LibraryStore.js';
import type { Playlist } from '../library/LibraryStore.js';
import type {
  MusicSession,
  Song
} from './types.js';

class MusicManager {
  private sessions = new Map<string, MusicSession>();
  private connections = new Map<string, VoiceConnection>();
  private players = new Map<string, AudioPlayer>();
  private processing = new Set<string>();

  getSession(guildId: string) {
    return this.sessions.get(guildId) ?? null;
  }

  async enqueue(
    guildId: string,
    voiceChannelId: string,
    song: Song
  ) {
    let session = this.sessions.get(guildId);

    if (!session) {
      session = {
        guildId,
        voiceChannelId,
        queue: [],
        currentSong: null,
        isPlaying: false,
        isPaused: false
      };

      this.sessions.set(guildId, session);
    }

    session.queue.push(song);

    void this.processQueue(guildId);

    return session;
  }

  async enqueueLibrary(
    guildId: string,
    voiceChannelId: string,
    libraryId: string,
    requestedBy: string
  ) {
    const entry = await libraryStore.findLibraryById(libraryId);

    if (!entry) return null;

    const song: Song = {
      id: randomUUID(),
      title: entry.title,
      artist: entry.artist,
      url: entry.url,
      requestedBy,
      duration: entry.duration,
      thumbnail: entry.thumbnail,
      filePath: entry.filePath,
      status: 'ready'
    };

    await this.enqueue(guildId, voiceChannelId, song);

    return song;
  }

  async enqueuePlaylist(
    guildId: string,
    voiceChannelId: string,
    playlist: Playlist,
    requestedBy: string
  ) {
    const songs: Song[] = [];

    for (const item of playlist.items) {
      if (!item.url && item.libraryId) {
        const entry = await libraryStore.findLibraryById(
          item.libraryId
        );

        if (!entry) continue;

        songs.push({
          id: randomUUID(),
          title: entry.title,
          artist: entry.artist,
          url: entry.url,
          requestedBy,
          duration: entry.duration,
          thumbnail: entry.thumbnail,
          filePath: entry.filePath,
          status: 'ready'
        });

        continue;
      }

      if (!item.url) continue;

      songs.push({
        id: randomUUID(),
        title: item.title,
        artist: item.artist,
        url: item.url,
        requestedBy,
        duration: item.duration,
        thumbnail: item.thumbnail,
        status: 'queued'
      });
    }

    for (const song of songs) {
      await this.enqueue(guildId, voiceChannelId, song);
    }

    return songs;
  }

  removeSong(guildId: string, songId: string) {
    const session = this.sessions.get(guildId);

    if (!session) return false;

    const before = session.queue.length;

    session.queue = session.queue.filter(
      (song) => song.id !== songId
    );

    return session.queue.length !== before;
  }

  skip(guildId: string) {
    const player = this.players.get(guildId);

    if (!player) return false;

    player.stop();

    return true;
  }

  pause(guildId: string) {
    const player = this.players.get(guildId);

    if (!player?.pause()) return false;

    const session = this.sessions.get(guildId);

    if (session) session.isPaused = true;

    return true;
  }

  resume(guildId: string) {
    const player = this.players.get(guildId);

    if (!player?.unpause()) return false;

    const session = this.sessions.get(guildId);

    if (session) session.isPaused = false;

    return true;
  }

  async stop(guildId: string) {
    await this.cleanup(guildId);
  }

  private async processQueue(guildId: string) {
    if (this.processing.has(guildId)) return;

    this.processing.add(guildId);

    try {
      while (true) {
        const session = this.sessions.get(guildId);

        if (!session || session.isPlaying) return;

        const song = session.queue[0];

        if (!song) {
          await this.cleanup(guildId);
          return;
        }

        if (song.status === 'error') {
          session.queue.shift();
          continue;
        }

        if (song.status !== 'ready' || !song.filePath) {
          const existing = song.url
            ? await libraryStore.findLibraryByUrl(song.url)
            : null;

          if (existing && existsSync(existing.filePath)) {
            Object.assign(song, {
              title: existing.title,
              artist: existing.artist,
              duration: existing.duration,
              thumbnail: existing.thumbnail,
              filePath: existing.filePath,
              status: 'ready'
            });
          } else {
            song.status = 'downloading';

            try {
              const downloaded = await downloadSong(song);

              Object.assign(song, downloaded, {
                status: 'ready'
              });

              await libraryStore.addLibrarySong({
                id: song.id,
                title: downloaded.title,
                artist: downloaded.artist,
                duration: downloaded.duration,
                thumbnail: downloaded.thumbnail,
                url: song.url,
                filePath: downloaded.filePath
              });
            } catch (error) {
              song.status = 'error';
              song.error =
                error instanceof Error
                  ? error.message
                  : 'Nedladdningen misslyckades.';

              session.queue.shift();
              continue;
            }
          }
        }

        const active = this.sessions.get(guildId);

        if (!active) return;

        if (active.queue[0]?.id !== song.id) {
          continue;
        }

        try {
          await this.startPlayback(active, song);
        } catch (error) {
          song.status = 'error';
          song.error =
            error instanceof Error
              ? error.message
              : 'Uppspelningen misslyckades.';

          active.queue.shift();
          active.isPlaying = false;
          active.currentSong = null;
          continue;
        }

        return;
      }
    } finally {
      this.processing.delete(guildId);
    }
  }

  private async startPlayback(
    session: MusicSession,
    song: Song
  ) {
    const connection = this.getConnection(
      session.guildId,
      session.voiceChannelId
    );

    const player = this.getPlayer(session.guildId);

    await entersState(
      connection,
      VoiceConnectionStatus.Ready,
      15_000
    );

    const resource = createAudioResource(song.filePath!, {
      inputType: StreamType.Arbitrary
    });

    session.queue.shift();
    session.currentSong = song;
    session.isPlaying = true;
    session.isPaused = false;

    player.play(resource);
    connection.subscribe(player);
  }

  private getConnection(
    guildId: string,
    channelId: string
  ) {
    const existing = this.connections.get(guildId);

    if (
      existing &&
      existing.joinConfig.channelId === channelId &&
      existing.state.status !== VoiceConnectionStatus.Destroyed
    ) {
      return existing;
    }

    existing?.destroy();

    const guild = discordClient.guilds.cache.get(guildId);

    if (!guild) {
      throw new Error('Boten finns inte på den här servern.');
    }

    const connection = joinVoiceChannel({
      channelId,
      guildId,
      adapterCreator: guild.voiceAdapterCreator,
      selfDeaf: true
    });

    connection.on(
      VoiceConnectionStatus.Disconnected,
      () => {
        connection.destroy();
        this.connections.delete(guildId);
      }
    );

    this.connections.set(guildId, connection);

    return connection;
  }

  private getPlayer(guildId: string) {
    const existing = this.players.get(guildId);

    if (existing) return existing;

    const player = createAudioPlayer();

    player.on(AudioPlayerStatus.Idle, () => {
      this.handleIdle(guildId);
    });

    player.on('error', (error) => {
      console.error('Spelarfel:', error);
      this.handleIdle(guildId);
    });

    this.players.set(guildId, player);

    return player;
  }

  private handleIdle(guildId: string) {
    const session = this.sessions.get(guildId);

    if (!session) return;

    session.currentSong = null;
    session.isPlaying = false;
    session.isPaused = false;

    void this.processQueue(guildId);
  }

  private async cleanup(guildId: string) {
    this.sessions.delete(guildId);

    const player = this.players.get(guildId);

    if (player) {
      player.stop(true);
      this.players.delete(guildId);
    }

    const connection = this.connections.get(guildId);

    if (connection) {
      connection.destroy();
      this.connections.delete(guildId);
    }
  }
}

export const musicManager = new MusicManager();
