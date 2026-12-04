class VoiceTracker {
  private users = new Map<
    string,
    Map<string, string>
  >();

  set(
    guildId: string,
    userId: string,
    channelId: string
  ) {
    if (!this.users.has(guildId)) {
      this.users.set(guildId, new Map());
    }

    this.users.get(guildId)!.set(
      userId,
      channelId
    );
  }

  remove(guildId: string, userId: string) {
    this.users.get(guildId)?.delete(userId);
  }

  getChannel(guildId: string, userId: string) {
    return this.users.get(guildId)?.get(userId) ?? null;
  }

  getUserChannels(userId: string) {
    const result: Array<{
      guildId: string;
      channelId: string;
    }> = [];

    for (const [guildId, users] of this.users) {
      const channelId = users.get(userId);

      if (channelId) {
        result.push({ guildId, channelId });
      }
    }

    return result;
  }
}

export const voiceTracker = new VoiceTracker();
