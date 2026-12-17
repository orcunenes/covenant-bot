import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../', import.meta.url));
const snowflake = /^\d{17,20}$/;

export function validateSettings(settings) {
  const checkId = (id, path) => {
    if (typeof id !== 'string' || (id && !snowflake.test(id))) {
      throw new Error(`${path}: use a Discord ID string or an empty string.`);
    }
  };
  for (const group of ['roles', 'logs', 'tickets']) {
    if (!settings[group] || typeof settings[group] !== 'object')
      throw new Error(`${group} is required.`);
    for (const [key, id] of Object.entries(settings[group])) checkId(id, `${group}.${key}`);
  }
  const keys = new Set();
  const roleIds = new Set();
  const registrationIds = ['registered', 'unregistered', 'male', 'female']
    .map((key) => settings.roles[key])
    .filter(Boolean);
  if (new Set(registrationIds).size !== registrationIds.length)
    throw new Error('Registration roles must have distinct IDs.');
  const protectedRoles = new Set(
    [...registrationIds, settings.roles.registerStaff, settings.roles.vip].filter(Boolean),
  );
  if (!Array.isArray(settings.roleMenus) || settings.roleMenus.length > 20)
    throw new Error('Invalid roleMenus.');
  for (const menu of settings.roleMenus) {
    if (!/^[a-z0-9-]{1,24}$/.test(menu.key) || keys.has(menu.key))
      throw new Error('Role menu keys must be unique.');
    keys.add(menu.key);
    if (
      typeof menu.title !== 'string' ||
      !menu.title.length ||
      menu.title.length > 80 ||
      typeof menu.multiple !== 'boolean'
    )
      throw new Error(`Invalid menu: ${menu.key}`);
    if (!Array.isArray(menu.roles) || menu.roles.length > 25)
      throw new Error('A role menu accepts up to 25 roles.');
    for (const role of menu.roles) {
      checkId(role.id, `roleMenus.${menu.key}`);
      if (protectedRoles.has(role.id))
        throw new Error('Self-service menus cannot grant registration, staff or VIP roles.');
      if (
        !role.id ||
        roleIds.has(role.id) ||
        typeof role.label !== 'string' ||
        !role.label.length ||
        role.label.length > 100
      )
        throw new Error(
          'Menu role IDs must be nonempty and unique; labels must be 1–100 characters.',
        );
      roleIds.add(role.id);
    }
  }
  const guard = settings.guard;
  if (!guard || typeof guard.enabled !== 'boolean' || typeof guard.blockInvites !== 'boolean')
    throw new Error('Invalid guard settings.');
  for (const [key, max] of Object.entries({
    spamThreshold: 100,
    spamWindowSeconds: 300,
    timeoutSeconds: 2419200,
    auditThreshold: 100,
    auditWindowSeconds: 300,
  })) {
    if (!Number.isInteger(guard[key]) || guard[key] < 1 || guard[key] > max)
      throw new Error(`Invalid guard.${key}`);
  }
  for (const key of ['exemptRoleIds', 'exemptUserIds']) {
    if (!Array.isArray(guard[key])) throw new Error(`guard.${key} must be an array.`);
    guard[key].forEach((id) => {
      checkId(id, key);
      if (!id) throw new Error(`${key} cannot contain empty IDs.`);
    });
  }
  return settings;
}

export function loadConfig(env = process.env, { credentials = true } = {}) {
  const configPath = resolve(root, env.CONFIG_PATH || 'config/local.json');
  const defaults = JSON.parse(readFileSync(resolve(root, 'config/example.json'), 'utf8'));
  const settings = existsSync(configPath) ? JSON.parse(readFileSync(configPath, 'utf8')) : defaults;
  validateSettings(settings);
  if (credentials && !env.DISCORD_TOKEN?.trim())
    throw new Error(
      'DISCORD_TOKEN is missing. Copy .env.example to .env and enter your bot token.',
    );
  if (credentials && !snowflake.test(env.GUILD_ID || ''))
    throw new Error('GUILD_ID must be a valid Discord server ID.');
  if (env.CLIENT_ID && !snowflake.test(env.CLIENT_ID))
    throw new Error('CLIENT_ID must be a Discord application ID.');
  if (env.VOICE_CHANNEL_ID && !snowflake.test(env.VOICE_CHANNEL_ID))
    throw new Error('VOICE_CHANNEL_ID is invalid.');
  if (env.ENABLE_PREFIX && !['true', 'false'].includes(env.ENABLE_PREFIX))
    throw new Error('ENABLE_PREFIX must be true or false.');
  const prefix = env.BOT_PREFIX || '.';
  if (prefix.length > 5 || /\s/.test(prefix))
    throw new Error('BOT_PREFIX must be 1–5 non-space characters.');
  return {
    ...settings,
    token: env.DISCORD_TOKEN,
    clientId: env.CLIENT_ID,
    guildId: env.GUILD_ID,
    prefix,
    enablePrefix: env.ENABLE_PREFIX !== 'false',
    voiceChannelId: env.VOICE_CHANNEL_ID,
    databasePath: resolve(root, env.DATABASE_PATH || 'data/covenant.sqlite'),
    configPath,
  };
}
