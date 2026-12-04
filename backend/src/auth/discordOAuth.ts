import { Router } from 'express';
import crypto from 'node:crypto';

const router = Router();

router.get('/discord', (req, res) => {
  const state = crypto.randomBytes(32).toString('hex');

  req.session.oauthState = state;

  const params = new URLSearchParams({
    client_id: process.env.DISCORD_CLIENT_ID!,
    redirect_uri: process.env.DISCORD_CALLBACK_URL!,
    response_type: 'code',
    scope: 'identify',
    state
  });

  res.redirect(
    `https://discord.com/oauth2/authorize?${params}`
  );
});

router.get('/discord/callback', async (req, res) => {
  try {
    const { code, state } = req.query;

    if (
      typeof code !== 'string' ||
      typeof state !== 'string' ||
      state !== req.session.oauthState
    ) {
      return res.status(400).send('Ogiltig OAuth-inloggning.');
    }

    delete req.session.oauthState;

    const tokenResponse = await fetch(
      'https://discord.com/api/oauth2/token',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: new URLSearchParams({
          client_id: process.env.DISCORD_CLIENT_ID!,
          client_secret: process.env.DISCORD_CLIENT_SECRET!,
          grant_type: 'authorization_code',
          code,
          redirect_uri: process.env.DISCORD_CALLBACK_URL!
        })
      }
    );

    if (!tokenResponse.ok) {
      return res.status(401).send('Kunde inte logga in.');
    }

    const tokenData = await tokenResponse.json();

    const userResponse = await fetch(
      'https://discord.com/api/users/@me',
      {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`
        }
      }
    );

    if (!userResponse.ok) {
      return res.status(401).send('Kunde inte hämta användaren.');
    }

    const user = await userResponse.json();

    // Förnya sessionen efter inloggning
    req.session.regenerate((error) => {
      if (error) {
        return res.status(500).send('Sessionsfel.');
      }

      req.session.user = {
        id: user.id,
        username: user.username,
        avatar: user.avatar
      };

      req.session.save((error) => {
        if (error) {
          return res.status(500).send('Kunde inte spara sessionen.');
        }

        res.redirect(process.env.FRONTEND_URL!);
      });
    });

  } catch (error) {
    console.error('OAuth error:', error);
    res.status(500).send('Ett fel uppstod vid inloggning.');
  }
});

router.post('/logout', (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      return res.status(500).json({
        error: 'Kunde inte logga ut.'
      });
    }

    res.clearCookie('music.sid');
    res.json({ success: true });
  });
});

export default router;
