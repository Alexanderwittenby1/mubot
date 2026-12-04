import { Router } from 'express';

import { requireAuth } from '../middleware/auth.js';
import { libraryStore } from '../library/LibraryStore.js';
import { isYouTubeUrl } from '../music/downloader.js';

const router = Router();

function getParam(value: string | string[]) {
  return Array.isArray(value) ? (value[0] ?? '') : value;
}

function parseName(value: unknown) {
  if (typeof value !== 'string') return null;

  const name = value.trim();

  if (name.length === 0 || name.length > 100) {
    return null;
  }

  return name;
}

router.get('/', requireAuth, async (req, res) => {
  const playlists = await libraryStore.listPlaylists(
    req.session.user!.id
  );

  res.json({ playlists });
});

router.post('/', requireAuth, async (req, res) => {
  const name = parseName(req.body?.name);

  if (!name) {
    return res.status(400).json({
      error: 'Namnet måste vara mellan 1 och 100 tecken.'
    });
  }

  const playlist = await libraryStore.createPlaylist(
    req.session.user!.id,
    name
  );

  res.status(201).json({ playlist });
});

router.patch('/:id', requireAuth, async (req, res) => {
  const id = getParam(req.params.id);
  const name = parseName(req.body?.name);

  if (!name) {
    return res.status(400).json({
      error: 'Namnet måste vara mellan 1 och 100 tecken.'
    });
  }

  const playlist = await libraryStore.renamePlaylist(
    req.session.user!.id,
    id,
    name
  );

  if (!playlist) {
    return res.status(404).json({
      error: 'Spellistan hittades inte.'
    });
  }

  res.json({ playlist });
});

router.delete('/:id', requireAuth, async (req, res) => {
  const id = getParam(req.params.id);

  const removed = await libraryStore.deletePlaylist(
    req.session.user!.id,
    id
  );

  if (!removed) {
    return res.status(404).json({
      error: 'Spellistan hittades inte.'
    });
  }

  res.json({ success: true });
});

router.post('/:id/items', requireAuth, async (req, res) => {
  const id = getParam(req.params.id);
  const ownerId = req.session.user!.id;
  const { url, libraryId } = req.body ?? {};

  if (typeof libraryId === 'string' && libraryId.length > 0) {
    const entry = await libraryStore.findLibraryById(libraryId);

    if (!entry) {
      return res.status(404).json({
        error: 'Låten finns inte i biblioteket.'
      });
    }

    const item = await libraryStore.addPlaylistItem(
      ownerId,
      id,
      {
        libraryId: entry.id,
        url: entry.url,
        title: entry.title,
        artist: entry.artist,
        duration: entry.duration,
        thumbnail: entry.thumbnail
      }
    );

    if (!item) {
      return res.status(404).json({
        error: 'Spellistan hittades inte.'
      });
    }

    return res.status(201).json({ item });
  }

  if (typeof url !== 'string' || !isYouTubeUrl(url)) {
    return res.status(400).json({
      error: 'Ange en giltig YouTube-länk eller en låt från biblioteket.'
    });
  }

  const item = await libraryStore.addPlaylistItem(
    ownerId,
    id,
    {
      url,
      title: url
    }
  );

  if (!item) {
    return res.status(404).json({
      error: 'Spellistan hittades inte.'
    });
  }

  res.status(201).json({ item });
});

router.delete('/:id/items/:itemId', requireAuth, async (req, res) => {
  const id = getParam(req.params.id);
  const itemId = getParam(req.params.itemId);

  const item = await libraryStore.removePlaylistItem(
    req.session.user!.id,
    id,
    itemId
  );

  if (!item) {
    return res.status(404).json({
      error: 'Låten finns inte i spellistan.'
    });
  }

  res.json({ success: true });
});

export default router;
