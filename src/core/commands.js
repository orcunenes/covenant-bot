import { SlashCommandBuilder } from 'discord.js';
import { UserError, requireCondition } from './errors.js';

const builders = { user: 'addUserOption', string: 'addStringOption', integer: 'addIntegerOption' };

export function slashData(command) {
  const data = new SlashCommandBuilder()
    .setName(command.name)
    .setDescription(command.description)
    .setDMPermission(false);
  if (command.permission && !command.registerStaff)
    data.setDefaultMemberPermissions(command.permission);
  for (const option of command.options || []) {
    data[builders[option.type]]((builder) => {
      builder
        .setName(option.name)
        .setDescription(option.description)
        .setRequired(Boolean(option.required));
      if (option.choices)
        builder.addChoices(...option.choices.map((value) => ({ name: value, value })));
      if (option.min !== undefined) builder.setMinValue(option.min);
      if (option.max !== undefined) builder.setMaxValue(option.max);
      if (option.type === 'string') builder.setMaxLength(option.length || 500);
      return builder;
    });
  }
  return data;
}

export function registry(commands) {
  const lookup = new Map();
  for (const command of commands)
    for (const name of [command.name, ...(command.aliases || [])]) {
      if (lookup.has(name)) throw new Error(`Duplicate command: ${name}`);
      lookup.set(name, command);
    }
  return lookup;
}

export function parseArguments(command, source) {
  const tokens = [...source.matchAll(/"([^"\n]*)"|'([^'\n]*)'|(\S+)/g)].map(
    (match) => match[1] ?? match[2] ?? match[3],
  );
  const values = {};
  for (const option of command.options || []) {
    const raw = option.rest ? tokens.splice(0).join(' ') : tokens.shift();
    if (!raw) {
      requireCondition(!option.required, `Kullanım: ${command.usage || command.name}`);
      continue;
    }
    let value = raw;
    if (option.type === 'integer') {
      requireCondition(/^\d+$/.test(raw), `${option.name}: tam sayı gir.`);
      value = Number(raw);
      requireCondition(
        Number.isSafeInteger(value) &&
          value >= (option.min ?? 0) &&
          value <= (option.max ?? Number.MAX_SAFE_INTEGER),
        `${option.name}: ${option.min ?? 0}–${option.max ?? '∞'} aralığında olmalı.`,
      );
    }
    if (option.type === 'user') {
      const match = raw.match(/^(?:<@!?(\d{17,20})>|(\d{17,20}))$/);
      value = match?.[1] || match?.[2];
      requireCondition(value, 'Geçerli bir kullanıcı etiketi veya ID gir.');
    }
    if (option.choices)
      requireCondition(option.choices.includes(value), `Seçenekler: ${option.choices.join(', ')}`);
    if (option.type === 'string')
      requireCondition(value.length <= (option.length || 500), `${option.name}: metin çok uzun.`);
    values[option.name] = value;
  }
  if (tokens.length)
    throw new UserError(`Fazla parametre. Kullanım: ${command.usage || command.name}`);
  return values;
}

export function interactionArguments(command, interaction) {
  return Object.fromEntries(
    (command.options || []).map((option) => {
      const value = interaction.options.get(option.name)?.value;
      return [option.name, value];
    }),
  );
}

export const userOption = (required = true) => ({
  name: 'uye',
  description: 'Üye etiketi veya ID',
  type: 'user',
  required,
});
export const reasonOption = {
  name: 'sebep',
  description: 'İşlem sebebi',
  type: 'string',
  rest: true,
};
export const stringOption = (name, description, extra = {}) => ({
  name,
  description,
  type: 'string',
  ...extra,
});
export const integerOption = (name, description, min, max, required = true) => ({
  name,
  description,
  type: 'integer',
  min,
  max,
  required,
});
