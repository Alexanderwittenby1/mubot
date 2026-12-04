import { Router } from 'express';
import { randomUUID } from 'node:crypto';

import { requireAuth } from '../middleware/auth.js';
import { voiceTracker } from '../discord/voiceTracker.js';
import { discordClient } from '../discord/bot.js';
import { musicManager } from '../music/MusicManager.js';
import { isYouTubeUrl } from '../music/downloader.js';
import { libraryStore } from '../library/LibraryStore.js';

const router = Router();

function getParam(value: string | string[]) {
  return Array.isArray(value) ? (value[0] ?? '') : value;
}

function getVoiceChannelId(
  guildId: string,
  userId: string
) {
  return voiceTracker.getChannel(guildId, userId);
}

type QueueTarget =
  | { ok: true; voiceChannelId: string }
  | {
      ok: false;
      status: number;
      error: string;
      extra?: Record<string, unknown>;
    };

function resolveQueueTarget(
  guildId: string,
  userId: string
): QueueTarget {
  const voiceChannelId = getVoiceChannelId(guildId, userId);

  if (!voiceChannelId) {
    return {
      ok: false,
      status: 403,
      error: 'Du måste vara i en röstkanal först.'
    };
  }

  const guild = discordClient.guilds.cache.get(guildId);

  if (!guild) {
    return {
      ok: false,
      status: 404,
      error: 'Boten finns inte på den här servern.'
    };
  }

  const voiceChannel = guild.channels.cache.get(voiceChannelId);

  if (!voiceChannel?.isVoiceBased()) {
    return {
      ok: false,
      status: 400,
      error: 'Röstkanalen kunde inte hittas.'
    };
  }

  const session = musicManager.getSession(guildId);

  if (session && session.voiceChannelId !== voiceChannelId) {
    return {
      ok: false,
      status: 409,
      error: 'Musiken spelas redan i en annan röstkanal.',
      extra: { currentChannelId: session.voiceChannelId }
    };
  }

  return { ok: true, voiceChannelId };
}

// Hämta inloggad användare
router.get('/me', requireAuth, (req, res) => {
  res.json(req.session.user);
});

// Hämta användarens aktuella röstkanaler
router.get('/voice', requireAuth, (req, res) => {
  const userId = req.session.user!.id;

  const channels = voiceTracker
    .getUserChannels(userId)
    .flatMap(({ guildId, channelId }) => {
      const guild = discordClient.guilds.cache.get(guildId);
      const channel = guild?.channels.cache.get(channelId);

      if (!guild || !channel) return [];

      return [{
        guildId,
        guildName: guild.name,
        channelId,
        channelName: channel.name
      }];
    });

  res.json({ channels });
});

// Hämta musikstatus
router.get('/:guildId/status', requireAuth, (req, res) => {
  const guildId = getParam(req.params.guildId);
  const userId = req.session.user!.id;

  if (!getVoiceChannelId(guildId, userId)) {
    return res.status(403).json({
      error: 'Du befinner dig inte i en röstkanal på servern.'
    });
  }

  res.json({
    session: musicManager.getSession(guildId)
  });
});

// Köa låt via URL
router.post('/:guildId/queue', requireAuth, async (req, res) => {
  const guildId = getParam(req.params.guildId);
  const userId = req.session.user!.id;
  const { url } = req.body ?? {};

  if (typeof url !== 'string' || url.length > 2048) {
    return res.status(400).json({
      error: 'Ogiltig URL.'
    });
  }

  if (!isYouTubeUrl(url)) {
    return res.status(400).json({
      error: 'Endast YouTube-länkar tillåts.'
    });
  }

  const target = resolveQueueTarget(guildId, userId);

  if (!target.ok) {
    return res
      .status(target.status)
      .json({ error: target.error, ...target.extra });
  }

  const song = {
    id: randomUUID(),
    title: 'Hämtar metadata...',
    url,
    requestedBy: userId,
    status: 'queued' as const
  };

  await musicManager.enqueue(
    guildId,
    target.voiceChannelId,
    song
  );

  res.json({
    success: true,
    message: 'Låten har lagts i kön.',
    song,
    queue: musicManager.getSession(guildId)?.queue ?? []
  });
});

// Köa en låt från biblioteket
router.post(
  '/:guildId/library/:libraryId',
  requireAuth,
  async (req, res) => {
    const guildId = getParam(req.params.guildId);
    const libraryId = getParam(req.params.libraryId);
    const userId = req.session.user!.id;

    const target = resolveQueueTarget(guildId, userId);

    if (!target.ok) {
      return res
        .status(target.status)
        .json({ error: target.error, ...target.extra });
    }

    const song = await musicManager.enqueueLibrary(
      guildId,
      target.voiceChannelId,
      libraryId,
      userId
    );

    if (!song) {
      return res.status(404).json({
        error: 'Låten finns inte i biblioteket.'
      });
    }

    res.json({
      success: true,
      message: 'Låten har lagts i kön.',
      song
    });
  }
);

// Köa en hel spellista
router.post(
  '/:guildId/playlists/:playlistId',
  requireAuth,
  async (req, res) => {
    const guildId = getParam(req.params.guildId);
    const playlistId = getParam(req.params.playlistId);
    const userId = req.session.user!.id;

    const playlist = await libraryStore.getPlaylist(
      userId,
      playlistId
    );

    if (!playlist) {
      return res.status(404).json({
        error: 'Spellistan hittades inte.'
      });
    }

    if (playlist.items.length === 0) {
      return res.status(400).json({
        error: 'Spellistan är tom.'
      });
    }

    const target = resolveQueueTarget(guildId, userId);

    if (!target.ok) {
      return res
        .status(target.status)
        .json({ error: target.error, ...target.extra });
    }

    const songs = await musicManager.enqueuePlaylist(
      guildId,
      target.voiceChannelId,
      playlist,
      userId
    );

    res.json({
      success: true,
      message: `${songs.length} låtar har lagts i kön.`,
      songs
    });
  }
);

// Ta bort låt från kön
router.delete(
  '/:guildId/queue/:songId',
  requireAuth,
  (req, res) => {
    const guildId = getParam(req.params.guildId);
    const songId = getParam(req.params.songId);

    if (!getVoiceChannelId(guildId, req.session.user!.id)) {
      return res.status(403).json({
        error: 'Du måste vara i en röstkanal först.'
      });
    }

    const removed = musicManager.removeSong(guildId, songId);

    if (!removed) {
      return res.status(404).json({
        error: 'Låten finns inte i kön.'
      });
    }

    res.json({
      success: true,
      queue: musicManager.getSession(guildId)?.queue ?? []
    });
  }
);

// Hoppa över låt
router.post('/:guildId/skip', requireAuth, (req, res) => {
  const guildId = getParam(req.params.guildId);

  if (!getVoiceChannelId(guildId, req.session.user!.id)) {
    return res.status(403).json({
      error: 'Du måste vara i en röstkanal först.'
    });
  }

  if (!musicManager.skip(guildId)) {
    return res.status(404).json({
      error: 'Ingen låt spelas just nu.'
    });
  }

  res.json({ success: true });
});

// Pausa
router.post('/:guildId/pause', requireAuth, (req, res) => {
  const guildId = getParam(req.params.guildId);

  if (!getVoiceChannelId(guildId, req.session.user!.id)) {
    return res.status(403).json({
      error: 'Du måste vara i en röstkanal först.'
    });
  }

  if (!musicManager.pause(guildId)) {
    return res.status(404).json({
      error: 'Ingen låt spelas just nu.'
    });
  }

  res.json({ success: true });
});

// Återuppta
router.post('/:guildId/resume', requireAuth, (req, res) => {
  const guildId = getParam(req.params.guildId);

  if (!getVoiceChannelId(guildId, req.session.user!.id)) {
    return res.status(403).json({
      error: 'Du måste vara i en röstkanal först.'
    });
  }

  if (!musicManager.resume(guildId)) {
    return res.status(404).json({
      error: 'Ingen låt är pausad.'
    });
  }

  res.json({ success: true });
});

// Stoppa och lämna röstkanalen
router.post('/:guildId/stop', requireAuth, async (req, res) => {
  const guildId = getParam(req.params.guildId);

  if (!getVoiceChannelId(guildId, req.session.user!.id)) {
    return res.status(403).json({
      error: 'Du måste vara i en röstkanal först.'
    });
  }

  await musicManager.stop(guildId);

  res.json({ success: true });
});

export default router;
