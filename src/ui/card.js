import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  MessageFlags,
  SeparatorBuilder,
  TextDisplayBuilder,
  escapeMarkdown,
} from 'discord.js';

export const colors = Object.freeze({
  primary: 0x8b5cf6,
  success: 0x3ba55c,
  warning: 0xfee75c,
  danger: 0xed4245,
  info: 0x5865f2,
});
export const safe = (value, max = 800) => escapeMarkdown(String(value ?? '—').slice(0, max));
export const text = (content) => new TextDisplayBuilder().setContent(content);
export const row = (...components) => new ActionRowBuilder().addComponents(components);
export const button = (customId, label, style = ButtonStyle.Secondary) =>
  new ButtonBuilder().setCustomId(customId).setLabel(label).setStyle(style);

export function card(
  title,
  body,
  { color = colors.primary, rows = [], footer = 'COVENANT • NEXT', ephemeral = false } = {},
) {
  const heading = `## ${title}`.slice(0, 200);
  const note = footer ? `-# ${footer}`.slice(0, 200) : '';
  const budget = 4000 - heading.length - note.length;
  const content = String(body || '—');
  const bounded = content.length > budget ? `${content.slice(0, budget - 1)}…` : content;
  const container = new ContainerBuilder()
    .setAccentColor(color)
    .addTextDisplayComponents(text(heading))
    .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
    .addTextDisplayComponents(text(bounded));
  for (const actionRow of rows) container.addActionRowComponents(actionRow);
  if (note) container.addTextDisplayComponents(text(note));
  return {
    flags: MessageFlags.IsComponentsV2 | (ephemeral ? MessageFlags.Ephemeral : 0),
    components: [container],
    allowedMentions: { parse: [], repliedUser: false },
  };
}
