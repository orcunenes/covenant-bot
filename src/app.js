import { Client, Events, GatewayIntentBits as I, Partials } from 'discord.js';
import { Store } from './core/database.js';
import { KeyedMutex } from './core/mutex.js';
import { Cooldowns } from './core/limits.js';
import { registry } from './core/commands.js';
import { logger } from './core/logger.js';
import { routeInteraction, routeMessage } from './core/router.js';
import { commands } from './commands/index.js';
import { createGuard } from './services/guard.js';
import { registerLogging } from './events/logging.js';
import { connectVoice } from './services/voice.js';

export function createApp(config) {
  const client = new Client({
    intents: [
      I.Guilds,
      I.GuildMembers,
      I.GuildMessages,
      I.MessageContent,
      I.GuildModeration,
      I.GuildVoiceStates,
      I.GuildExpressions,
      I.GuildInvites,
    ],
    partials: [Partials.Message, Partials.Channel, Partials.GuildMember],
    allowedMentions: { parse: [], repliedUser: false },
    sweepers: { messages: { interval: 300, lifetime: 1800 } },
  });
  const app = {
    client,
    config,
    store: new Store(config.databasePath),
    mutex: new KeyedMutex(),
    cooldowns: new Cooldowns(),
    commands,
    lookup: registry(commands),
    pending: new Set(),
    stopping: false,
    voice: null,
  };
  const guard = createGuard(app);
  const on = (event, handler) =>
    client.on(event, (...args) => {
      if (app.stopping) return;
      const task = Promise.resolve()
        .then(() => handler(...args))
        .catch((error) => logger.error(`event.${event}`, error));
      app.pending.add(task);
      task.finally(() => app.pending.delete(task));
    });
  on(Events.InteractionCreate, (interaction) => routeInteraction(app, interaction));
  on(Events.MessageCreate, async (message) => {
    if (!(await guard.message(message))) await routeMessage(app, message);
  });
  on(Events.GuildAuditLogEntryCreate, (entry, guild) => guard.audit(entry, guild));
  on(Events.Error, (error) => logger.error('client', error));
  on(Events.ShardError, (error) => logger.error('shard', error));
  on(Events.ClientReady, async () => {
    logger.info('bot.ready', {
      user: client.user.tag,
      commands: commands.length,
      guild: config.guildId,
    });
    const guild = client.guilds.cache.get(config.guildId);
    if (!guild) {
      logger.info('guild.missing', { hint: 'Invite the bot to GUILD_ID before using commands.' });
      return;
    }
    try {
      app.voice = await connectVoice(app, guild);
    } catch (error) {
      logger.error('voice.start', error);
    }
  });
  registerLogging(app, on);
  const timer = setInterval(() => {
    try {
      app.cooldowns.prune();
      guard.prune();
      for (const prefix of ['registration:', 'marriage:', 'ticket-form:', 'backfill:'])
        for (const { key, value } of app.store.list(prefix))
          if (value.expires < Date.now()) app.store.delete(key);
    } catch (error) {
      logger.error('maintenance', error);
    }
  }, 60000);
  timer.unref();
  app.stop = async () => {
    if (app.stopping) return;
    app.stopping = true;
    clearInterval(timer);
    await Promise.allSettled([...app.pending]);
    if (app.voice && app.voice.state.status !== 'destroyed') app.voice.destroy();
    await client.destroy();
    app.store.close();
  };
  return app;
}
