import { REST, Routes } from 'discord.js';
import { loadConfig } from '../src/config.js';
import { commands } from '../src/commands/index.js';
import { slashData } from '../src/core/commands.js';
import { logger } from '../src/core/logger.js';

try {
  const config = loadConfig();
  if (!config.clientId) throw new Error('CLIENT_ID is required for slash-command deployment.');
  const rest = new REST({ version: '10' }).setToken(config.token);
  const application = await rest.get(Routes.oauth2CurrentApplication());
  if (application.id !== config.clientId)
    throw new Error('CLIENT_ID does not match the bot token.');
  const route = Routes.applicationGuildCommands(config.clientId, config.guildId);
  const existing = await rest.get(route);
  for (const command of commands) {
    const body = slashData(command).toJSON();
    const match = existing.find((item) => item.name === command.name && item.type === 1);
    if (match)
      await rest.patch(Routes.applicationGuildCommand(config.clientId, config.guildId, match.id), {
        body,
      });
    else await rest.post(route, { body });
  }
  logger.info('commands.deployed', { count: commands.length, guildId: config.guildId });
} catch (error) {
  if (!error.code) console.error(error.message);
  else logger.error('commands.deploy', error);
  process.exitCode = 1;
}
