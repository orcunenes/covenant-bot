import { ChannelType, PermissionFlagsBits as P, ButtonStyle } from 'discord.js';
import { requireCondition } from '../core/errors.js';
import { card, row, button, safe, colors } from '../ui/card.js';
import { sendLog } from './audit.js';

const ticketKey = (guildId, channelId) => `ticket:${guildId}:${channelId}`;
const activeKey = (guildId, ownerId) => `ticket-active:${guildId}:${ownerId}`;

export function ticketCard(ticket) {
  return card(
    ticket.closed ? 'Talep kapatıldı' : 'Covenant • Destek odası',
    `**Konu:** ${safe(ticket.subject, 100)}\n**Üye:** <@${ticket.ownerId}>\n\n${safe(ticket.description, 1200)}\n\n${ticket.closed ? 'Bu oda arşiv olarak saklanıyor.' : 'Destek ekibi burada yanıt verecek. Talebi üye veya destek ekibi kapatabilir.'}`,
    {
      color: ticket.closed ? colors.success : colors.primary,
      rows: [
        row(
          button(
            `ticket:close:${ticket.channelId}`,
            'Talebi kapat',
            ButtonStyle.Danger,
          ).setDisabled(ticket.closed),
        ),
      ],
    },
  );
}

export async function openTicket(ctx, subject, description) {
  return ctx.app.mutex.run(`ticket-user:${ctx.guild.id}:${ctx.user.id}`, async () => {
    const { categoryId, supportRoleId } = ctx.app.config.tickets;
    requireCondition(
      categoryId && supportRoleId,
      'Destek kategorisi ve destek rolü henüz ayarlanmadı.',
    );
    const category = await ctx.guild.channels.fetch(categoryId);
    const support = await ctx.guild.roles.fetch(supportRoleId);
    requireCondition(category?.type === ChannelType.GuildCategory, 'Destek kategorisi bulunamadı.');
    requireCondition(
      support && support.id !== ctx.guild.id,
      'Destek rolü geçerli olmalı; @everyone kullanılamaz.',
    );
    const active = ctx.app.store.get(activeKey(ctx.guild.id, ctx.user.id));
    if (active) {
      const existing = await ctx.guild.channels.fetch(active.channelId).catch((error) => {
        if (error.code === 10003) return null;
        throw error;
      });
      if (existing) {
        const ticket = ctx.app.store.get(ticketKey(ctx.guild.id, existing.id));
        if (ticket && !ticket.messageId) {
          const message = await existing.send(ticketCard(ticket));
          ctx.app.store.set(ticketKey(ctx.guild.id, existing.id), {
            ...ticket,
            messageId: message.id,
          });
        }
        return ctx.reply(
          card('Açık talebin var', `<#${existing.id}> kanalından devam edebilirsin.`),
        );
      }
      ctx.app.store.delete(activeKey(ctx.guild.id, ctx.user.id));
    }
    const permissions = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles];
    const channel = await ctx.guild.channels.create({
      name: `talep-${ctx.user.id.slice(-8)}`,
      type: ChannelType.GuildText,
      parent: categoryId,
      topic: `Covenant ticket | owner:${ctx.user.id}`,
      permissionOverwrites: [
        { id: ctx.guild.id, deny: [P.ViewChannel] },
        { id: ctx.user.id, allow: permissions },
        { id: supportRoleId, allow: permissions },
        { id: ctx.app.client.user.id, allow: [...permissions, P.ManageChannels, P.ManageRoles] },
      ],
      reason: `Destek talebi: ${ctx.user.id}`,
    });
    const ticket = {
      channelId: channel.id,
      ownerId: ctx.user.id,
      subject,
      description,
      closed: false,
      createdAt: Date.now(),
    };
    ctx.app.store.set(ticketKey(ctx.guild.id, channel.id), ticket);
    ctx.app.store.set(activeKey(ctx.guild.id, ctx.user.id), { channelId: channel.id });
    const message = await channel.send(ticketCard(ticket));
    ctx.app.store.set(ticketKey(ctx.guild.id, channel.id), { ...ticket, messageId: message.id });
    await sendLog(
      ctx.app,
      ctx.guild,
      'moderation',
      'Destek talebi açıldı',
      `<@${ctx.user.id}> · <#${channel.id}>\n${safe(subject)}`,
    );
    return ctx.reply(
      card('Destek odan hazır', `<#${channel.id}> kanalından ekibimizle konuşabilirsin.`, {
        color: colors.success,
      }),
    );
  });
}

export async function closeTicket(ctx, channelId) {
  return ctx.app.mutex.run(`ticket-close:${channelId}`, async () => {
    const key = ticketKey(ctx.guild.id, channelId);
    const ticket = ctx.app.store.get(key);
    requireCondition(
      ticket &&
        !ticket.closed &&
        ctx.channel.id === channelId &&
        ctx.source.message.id === ticket.messageId,
      'Bu talep artık açık değil veya panel geçersiz.',
    );
    const staff =
      ctx.member.permissions.has(P.ManageChannels) ||
      ctx.member.roles.cache.has(ctx.app.config.tickets.supportRoleId);
    requireCondition(
      ctx.user.id === ticket.ownerId || staff,
      'Talebi yalnızca talep sahibi veya destek ekibi kapatabilir.',
    );
    await ctx.channel.permissionOverwrites.edit(
      ticket.ownerId,
      { SendMessages: false, AddReactions: false },
      { reason: `Talebi kapatan: ${ctx.user.id}` },
    );
    const closed = { ...ticket, closed: true, closedBy: ctx.user.id, closedAt: Date.now() };
    ctx.app.store.set(key, closed);
    ctx.app.store.delete(activeKey(ctx.guild.id, ticket.ownerId));
    await ctx.source.message.edit(ticketCard(closed));
    await sendLog(
      ctx.app,
      ctx.guild,
      'moderation',
      'Destek talebi kapatıldı',
      `<#${channelId}> · <@${ctx.user.id}>\nMesajlar arşiv olarak kanalda saklandı.`,
    );
    return ctx.reply(
      card('Talep kapatıldı', 'Konuşma bu kanalda arşiv olarak saklanıyor.', {
        color: colors.success,
      }),
    );
  });
}
