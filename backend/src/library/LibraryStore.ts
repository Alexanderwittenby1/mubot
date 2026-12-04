import { randomUUID } from 'node:crypto';
import {
  mkdir,
  readFile,
  readdir,
  rename,
  stat,
  unlink,
  writeFile
} from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { DOWNLOAD_DIR } from '../music/downloader.js';

export interface LibrarySong {
  id: string;
  title: string;
  artist?: string;
  duration?: number;
  thumbnail?: string;
  url: string;
  filePath: string;
  downloadedAt: string;
}

export interface PlaylistItem {
  id: string;
  libraryId?: string;
  url: string;
  title: string;
  artist?: string;
  duration?: number;
  thumbnail?: string;
}

export interface Playlist {
  id: string;
  name: string;
  ownerId: string;
  items: PlaylistItem[];
  createdAt: string;
}

interface StoreData {
  library: LibrarySong[];
  playlists: Playlist[];
}

const DATA_DIR =
  process.env.DATA_DIR ??
  fileURLToPath(new URL('../../../data', import.meta.url));

const DATA_FILE = path.join(DATA_DIR, 'music.json');

class LibraryStore {
  private library: LibrarySong[] = [];
  private playlists: Playlist[] = [];
  private loaded: Promise<void> | null = null;
  private saving: Promise<void> = Promise.resolve();

  private ensureLoaded() {
    if (!this.loaded) {
      this.loaded = this.load();
    }

    return this.loaded;
  }

  private async load() {
    try {
      const raw = await readFile(DATA_FILE, 'utf8');
      const data = JSON.parse(raw) as Partial<StoreData>;

      this.library = Array.isArray(data.library) ? data.library : [];
      this.playlists = Array.isArray(data.playlists) ? data.playlists : [];
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;

      if (code !== 'ENOENT') {
        console.error('Kunde inte läsa musikdata:', error);
      }
    }

    await this.importDownloads();
    await this.pruneMissingFiles();
  }

  private async importDownloads() {
    let files: string[];

    try {
      files = await readdir(DOWNLOAD_DIR);
    } catch {
      return;
    }

    const known = new Set(
      this.library.map((song) => path.resolve(song.filePath))
    );

    let changed = false;

    for (const file of files) {
      if (!file.toLowerCase().endsWith('.mp3')) continue;

      const filePath = path.join(DOWNLOAD_DIR, file);

      if (known.has(path.resolve(filePath))) continue;

      try {
        const info = await stat(filePath);

        this.library.push({
          id: randomUUID(),
          title: path.basename(file, path.extname(file)),
          url: '',
          filePath,
          downloadedAt: info.mtime.toISOString()
        });

        changed = true;
      } catch {
        // Filen försvann under skanningen.
      }
    }

    if (changed) {
      await this.save();
    }
  }

  private async pruneMissingFiles() {
    const existing: LibrarySong[] = [];

    for (const song of this.library) {
      try {
        await stat(song.filePath);
        existing.push(song);
      } catch {
        // Filen finns inte längre, ta bort posten.
      }
    }

    if (existing.length !== this.library.length) {
      this.library = existing;
      await this.save();
    }
  }

  private save() {
    const payload = JSON.stringify(
      {
        library: this.library,
        playlists: this.playlists
      } satisfies StoreData,
      null,
      2
    );

    this.saving = this.saving
      .then(async () => {
        await mkdir(DATA_DIR, { recursive: true });

        const tempFile = `${DATA_FILE}.tmp`;

        await writeFile(tempFile, payload);
        await rename(tempFile, DATA_FILE);
      })
      .catch((error) => {
        console.error('Kunde inte spara musikdata:', error);
      });

    return this.saving;
  }

  async listLibrary() {
    await this.ensureLoaded();

    return [...this.library].sort((a, b) =>
      b.downloadedAt.localeCompare(a.downloadedAt)
    );
  }

  async findLibraryById(id: string) {
    await this.ensureLoaded();

    return this.library.find((song) => song.id === id) ?? null;
  }

  async findLibraryByUrl(url: string) {
    await this.ensureLoaded();

    return (
      this.library.find(
        (song) => song.url !== '' && song.url === url
      ) ?? null
    );
  }

  async addLibrarySong(
    song: Omit<LibrarySong, 'downloadedAt'> & {
      downloadedAt?: string;
    }
  ) {
    await this.ensureLoaded();

    const existing = song.url
      ? this.library.find((item) => item.url === song.url)
      : undefined;

    if (existing) {
      Object.assign(existing, song, {
        id: existing.id,
        downloadedAt:
          song.downloadedAt ?? existing.downloadedAt
      });

      await this.save();

      return existing;
    }

    const entry: LibrarySong = {
      ...song,
      downloadedAt:
        song.downloadedAt ?? new Date().toISOString()
    };

    this.library.push(entry);
    await this.save();

    return entry;
  }

  async removeLibrarySong(id: string) {
    await this.ensureLoaded();

    const index = this.library.findIndex(
      (song) => song.id === id
    );

    if (index === -1) return null;

    const [song] = this.library.splice(index, 1);

    if (song) {
      try {
        await unlink(song.filePath);
      } catch {
        // Filen kan redan vara borttagen.
      }
    }

    await this.save();

    return song ?? null;
  }

  async listPlaylists(ownerId: string) {
    await this.ensureLoaded();

    return this.playlists
      .filter((playlist) => playlist.ownerId === ownerId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async getPlaylist(ownerId: string, id: string) {
    await this.ensureLoaded();

    return (
      this.playlists.find(
        (playlist) =>
          playlist.id === id && playlist.ownerId === ownerId
      ) ?? null
    );
  }

  async createPlaylist(ownerId: string, name: string) {
    await this.ensureLoaded();

    const playlist: Playlist = {
      id: randomUUID(),
      name,
      ownerId,
      items: [],
      createdAt: new Date().toISOString()
    };

    this.playlists.push(playlist);
    await this.save();

    return playlist;
  }

  async renamePlaylist(
    ownerId: string,
    id: string,
    name: string
  ) {
    const playlist = await this.getPlaylist(ownerId, id);

    if (!playlist) return null;

    playlist.name = name;
    await this.save();

    return playlist;
  }

  async deletePlaylist(ownerId: string, id: string) {
    await this.ensureLoaded();

    const index = this.playlists.findIndex(
      (playlist) =>
        playlist.id === id && playlist.ownerId === ownerId
    );

    if (index === -1) return false;

    this.playlists.splice(index, 1);
    await this.save();

    return true;
  }

  async addPlaylistItem(
    ownerId: string,
    playlistId: string,
    item: Omit<PlaylistItem, 'id'>
  ) {
    const playlist = await this.getPlaylist(ownerId, playlistId);

    if (!playlist) return null;

    const entry: PlaylistItem = {
      ...item,
      id: randomUUID()
    };

    playlist.items.push(entry);
    await this.save();

    return entry;
  }

  async removePlaylistItem(
    ownerId: string,
    playlistId: string,
    itemId: string
  ) {
    const playlist = await this.getPlaylist(ownerId, playlistId);

    if (!playlist) return null;

    const index = playlist.items.findIndex(
      (item) => item.id === itemId
    );

    if (index === -1) return null;

    const [item] = playlist.items.splice(index, 1);
    await this.save();

    return item ?? null;
  }
}

export const libraryStore = new LibraryStore();
