import { randomBytes } from 'node:crypto';
import { ButtonStyle, PermissionFlagsBits as P } from 'discord.js';
import { userOption } from '../core/commands.js';
import { assertHierarchy } from '../core/permissions.js';
import { requireCondition } from '../core/errors.js';
import { card, button, row, colors } from '../ui/card.js';
import { changeCategoryRoles } from '../services/roles.js';
import { recordAction } from '../services/audit.js';

export const registrationCommands = [
  {
    name: 'kayit',
    aliases: ['k', 'kayıt'],
    description: 'Butonlarla üye kaydı yap',
    category: 'Kayıt',
    permission: P.ManageRoles,
    registerStaff: true,
    botPermissions: [P.ManageRoles],
    options: [userOption()],
    usage: 'kayit @üye',
    async execute(ctx) {
      const target = await ctx.target();
      assertHierarchy(ctx.member, target, await ctx.botMember(), ctx.guild, 'manageable');
      const roles = ctx.app.config.roles;
      requireCondition(
        roles.registered && roles.male && roles.female,
        'Kayıt rolleri config/local.json içinde ayarlanmalı.',
      );
      const id = randomBytes(6).toString('hex');
      ctx.app.store.set(`registration:${ctx.guild.id}:${id}`, {
        targetId: target.id,
        staffId: ctx.user.id,
        expires: Date.now() + 300000,
      });
      return ctx.reply(
        card(
          'Covenant • Kayıt masası',
          `<@${target.id}> için kayıt türünü seç.\nBu paneli yalnızca <@${ctx.user.id}> kullanabilir; 5 dakika geçerlidir.`,
          {
            rows: [
              row(
                button(`register:${id}:male`, 'Erkek', ButtonStyle.Primary),
                button(`register:${id}:female`, 'Kadın', ButtonStyle.Secondary),
              ),
            ],
          },
        ),
      );
    },
  },
  {
    name: 'vip',
    description: 'Bir üyeye VIP rolünü ver',
    category: 'Kayıt',
    permission: P.ManageRoles,
    botPermissions: [P.ManageRoles],
    options: [userOption()],
    usage: 'vip @üye',
    async execute(ctx) {
      const target = await ctx.target();
      assertHierarchy(ctx.member, target, await ctx.botMember(), ctx.guild, 'manageable');
      const id = ctx.app.config.roles.vip;
      requireCondition(id, 'VIP rolü ayarlanmadı.');
      await ctx.app.mutex.run(`roles:${ctx.guild.id}:${target.id}`, () =>
        changeCategoryRoles(ctx.guild, target, [id], [id], ctx.auditReason()),
      );
      await recordAction(ctx, 'vip', target.id);
      return ctx.reply(
        card('VIP verildi', `<@${target.id}> artık VIP.`, { color: colors.success }),
      );
    },
  },
];
