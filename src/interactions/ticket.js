import { randomBytes } from 'node:crypto';
import {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  PermissionFlagsBits as P,
} from 'discord.js';
import { row } from '../ui/card.js';
import { assertPermission } from '../core/permissions.js';
import { requireCondition } from '../core/errors.js';
import { openTicket, closeTicket } from '../services/tickets.js';

export const ticket = {
  namespace: 'ticket',
  async execute(ctx, [action, id]) {
    if (action === 'open') {
      requireCondition(ctx.source.isButton(), 'Geçersiz destek paneli.');
      requireCondition(
        ctx.app.config.tickets.categoryId && ctx.app.config.tickets.supportRoleId,
        'Destek sistemi henüz ayarlanmadı.',
      );
      const nonce = randomBytes(6).toString('hex');
      ctx.app.store.set(`ticket-form:${ctx.guild.id}:${nonce}`, {
        ownerId: ctx.user.id,
        channelId: ctx.channel.id,
        expires: Date.now() + 600000,
      });
      const modal = new ModalBuilder()
        .setCustomId(`ticket:create:${nonce}`)
        .setTitle('Covenant • Destek talebi')
        .addComponents(
          row(
            new TextInputBuilder()
              .setCustomId('subject')
              .setLabel('Konu')
              .setStyle(TextInputStyle.Short)
              .setRequired(true)
              .setMinLength(3)
              .setMaxLength(100),
          ),
          row(
            new TextInputBuilder()
              .setCustomId('description')
              .setLabel('Sana nasıl yardımcı olabiliriz?')
              .setStyle(TextInputStyle.Paragraph)
              .setRequired(true)
              .setMinLength(10)
              .setMaxLength(1200),
          ),
        );
      return ctx.source.showModal(modal);
    }
    await ctx.defer();
    const me = await ctx.botMember();
    assertPermission(me, P.ManageChannels, null, 'Botun Kanalları Yönet yetkisi eksik.');
    assertPermission(
      me,
      P.ManageRoles,
      null,
      'Botun Rolleri Yönet yetkisi eksik (kanal izinleri için gerekli).',
    );
    if (action === 'create') {
      requireCondition(ctx.source.isModalSubmit(), 'Geçersiz destek formu.');
      const key = `ticket-form:${ctx.guild.id}:${id}`;
      const form = ctx.app.store.get(key);
      requireCondition(
        form &&
          form.ownerId === ctx.user.id &&
          form.channelId === ctx.channel.id &&
          form.expires > Date.now(),
        'Destek formunun süresi dolmuş. Paneli yeniden aç.',
      );
      const subject = ctx.source.fields.getTextInputValue('subject').trim();
      const description = ctx.source.fields.getTextInputValue('description').trim();
      requireCondition(
        subject.length >= 3 &&
          subject.length <= 100 &&
          description.length >= 10 &&
          description.length <= 1200,
        'Konu en az 3, açıklama en az 10 karakter olmalı.',
      );
      const response = await openTicket(ctx, subject, description);
      ctx.app.store.delete(key);
      return response;
    }
    requireCondition(action === 'close' && ctx.source.isButton(), 'Geçersiz destek işlemi.');
    return closeTicket(ctx, id);
  },
};
