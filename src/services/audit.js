import { card, colors, safe } from '../ui/card.js';
import { logger } from '../core/logger.js';

export async function sendLog(app, guild, category, title, body) {
  const id = app.config.logs[category] || app.config.logs.default;
  if (!id) return;
  try {
    const channel = await guild.channels.fetch(id);
    if (!channel?.isSendable()) throw new Error('Invalid log channel');
    await channel.send(
      card(title, body, {
        color: colors.info,
        footer: `COVENANT • <t:${Math.floor(Date.now() / 1000)}:f>`,
      }),
    );
  } catch (error) {
    logger.error(`log.${category}`, error);
  }
}

export async function recordAction(ctx, action, targetId, reason = ctx.reason()) {
  let id;
  try {
    id = ctx.app.store.addCase({
      guildId: ctx.guild.id,
      actorId: ctx.user.id,
      targetId,
      action,
      reason,
    });
  } catch (error) {
    logger.error('case.persist', error);
  }
  await sendLog(
    ctx.app,
    ctx.guild,
    action === 'register' ? 'registration' : 'moderation',
    `İşlem: ${action}`,
    `**Kayıt:** ${id ? `#${id}` : 'veritabanına kaydedilemedi'}\n**Üye:** <@${targetId}>\n**Yetkili:** <@${ctx.user.id}>\n**Sebep:** ${safe(reason)}`,
  );
  return id;
}
