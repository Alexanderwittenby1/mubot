import {
  Client,
  GatewayIntentBits
} from 'discord.js';

import { voiceTracker } from './voiceTracker.js';

export const discordClient = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates
  ]
});

discordClient.once('clientReady', () => {
  console.log(
    `Discord-bot ansluten som ${discordClient.user?.tag}`
  );

  // Synka befintliga röststatusar vid uppstart
  for (const guild of discordClient.guilds.cache.values()) {
    for (const state of guild.voiceStates.cache.values()) {
      if (state.channelId) {
        voiceTracker.set(
          guild.id,
          state.id,
          state.channelId
        );
      }
    }
  }
});

// Håll koll på när användare byter kanal
discordClient.on('voiceStateUpdate', (oldState, newState) => {
  const guildId = newState.guild.id;
  const userId = newState.id;
  const channelId = newState.channelId;

  if (channelId) {
    voiceTracker.set(guildId, userId, channelId);
  } else {
    voiceTracker.remove(guildId, userId);
  }
});

export async function startBot() {
  await discordClient.login(
    process.env.DISCORD_BOT_TOKEN
  );
}
