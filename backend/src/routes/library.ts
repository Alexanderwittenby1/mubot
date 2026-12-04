import { Router } from 'express';

import { requireAuth } from '../middleware/auth.js';
import { libraryStore } from '../library/LibraryStore.js';

const router = Router();

function getParam(value: string | string[]) {
  return Array.isArray(value) ? (value[0] ?? '') : value;
}

router.get('/', requireAuth, async (_req, res) => {
  const songs = await libraryStore.listLibrary();

  res.json({ songs });
});

router.delete('/:id', requireAuth, async (req, res) => {
  const id = getParam(req.params.id);

  const removed = await libraryStore.removeLibrarySong(id);

  if (!removed) {
    return res.status(404).json({
      error: 'Låten finns inte i biblioteket.'
    });
  }

  res.json({ success: true, song: removed });
});

export default router;
