import { mkdir, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Ytdl } from '@distube/ytdl-core';
import type { Song } from './types.js';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static') as string | null;

const ytdl = new Ytdl();

export const DOWNLOAD_DIR =
  process.env.DOWNLOAD_DIR ??
  fileURLToPath(new URL('../../../Downloads', import.meta.url));

export interface DownloadedSong {
  title: string;
  artist: string;
  duration: number;
  thumbnail?: string;
  filePath: string;
}

export function isYouTubeUrl(value: string) {
  let url: URL;

  try {
    url = new URL(value);
  } catch {
    return false;
  }

  if (!['http:', 'https:'].includes(url.protocol)) {
    return false;
  }

  const host = url.hostname.replace(/^www\./, '');

  return (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtu.be'
  );
}

export async function downloadSong(
  song: Song
): Promise<DownloadedSong> {
  if (!ffmpegPath) {
    throw new Error('ffmpeg saknas. Kör "npm install" i backend.');
  }

  const info = await ytdl.getInfo(song.url);
  const details = info.videoDetails;

  const thumbnail = [...details.thumbnails].sort(
    (a, b) => (b.width ?? 0) - (a.width ?? 0)
  )[0]?.url;

  await mkdir(DOWNLOAD_DIR, { recursive: true });

  const filePath = path.join(DOWNLOAD_DIR, `${song.id}.mp3`);

  try {
    await convertToMp3(song.url, filePath);
  } catch (error) {
    await rm(filePath, { force: true });
    throw error;
  }

  return {
    title: details.title,
    artist: details.author.name,
    duration: details.lengthSeconds,
    thumbnail,
    filePath
  };
}

function convertToMp3(url: string, filePath: string) {
  return new Promise<void>((resolve, reject) => {
    const input = ytdl.download(url, {
      quality: 'highestaudio'
    });

    const ffmpeg = spawn(ffmpegPath!, [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-i',
      'pipe:0',
      '-vn',
      '-acodec',
      'libmp3lame',
      '-q:a',
      '2',
      filePath
    ]);

    input.on('error', reject);
    ffmpeg.on('error', reject);

    ffmpeg.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`ffmpeg avslutades med kod ${code}.`));
      }
    });

    input.pipe(ffmpeg.stdin!);
  });
}
