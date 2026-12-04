import 'dotenv/config';

import path from 'node:path';
import express from 'express';
import cors from 'cors';
import session from 'express-session';
import createMemoryStore from 'memorystore';

import discordOAuth from './auth/discordOAuth.js';
import musicRoutes from './routes/music.js';
import libraryRoutes from './routes/library.js';
import playlistRoutes from './routes/playlists.js';
import {
  discordClient,
  startBot
} from './discord/bot.js';
import { musicManager } from './music/MusicManager.js';

const app = express();

const PORT = Number(process.env.PORT) || 3000;

const requiredEnv = [
  'SESSION_SECRET',
  'DISCORD_CLIENT_ID',
  'DISCORD_CLIENT_SECRET',
  'DISCORD_BOT_TOKEN',
  'DISCORD_CALLBACK_URL',
  'FRONTEND_URL'
];

const missingEnv = requiredEnv.filter(
  (name) => !process.env[name]
);

if (missingEnv.length > 0) {
  throw new Error(
    `Saknade miljövariabler: ${missingEnv.join(', ')}`
  );
}

const MemoryStore = createMemoryStore(session);

if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

app.use(cors({
  origin: process.env.FRONTEND_URL,
  credentials: true
}));

app.use(express.json());

const secureCookie =
  process.env.SESSION_COOKIE_SECURE === 'true' ||
  (process.env.SESSION_COOKIE_SECURE !== 'false' &&
    process.env.NODE_ENV === 'production');

app.use(session({
  name: 'music.sid',
  secret: process.env.SESSION_SECRET!,
  store: new MemoryStore({
    checkPeriod: 1000 * 60 * 60 * 24
  }),
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: secureCookie,
    sameSite: 'lax',
    maxAge: 1000 * 60 * 60 * 24 * 7
  }
}));

app.use('/auth', discordOAuth);
app.use('/api/music', musicRoutes);
app.use('/api/library', libraryRoutes);
app.use('/api/playlists', playlistRoutes);

app.get('/health', (_req, res) => {
  res.json({
    status: 'Backend online'
  });
});

const frontendDist = process.env.FRONTEND_DIST;

if (frontendDist) {
  app.use(express.static(frontendDist));

  app.use((req, res, next) => {
    if (
      req.method !== 'GET' ||
      req.path.startsWith('/api') ||
      req.path.startsWith('/auth')
    ) {
      return next();
    }

    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

async function start() {
  await startBot();

  app.listen(PORT, () => {
    console.log(`Backend körs på port ${PORT}`);
  });
}

async function shutdown(signal: string) {
  console.log(`Tar emot ${signal}, stänger av...`);

  for (const guild of discordClient.guilds.cache.values()) {
    await musicManager.stop(guild.id);
  }

  discordClient.destroy();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

start().catch(console.error);
