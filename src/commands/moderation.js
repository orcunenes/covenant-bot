import { PermissionFlagsBits as P } from 'discord.js';
import { userOption, reasonOption, integerOption } from '../core/commands.js';
import { assertHierarchy } from '../core/permissions.js';
import { requireCondition } from '../core/errors.js';
import { card, colors, safe } from '../ui/card.js';
import { recordAction, sendLog } from '../services/audit.js';

async function success(ctx, action, targetId, description) {
  const id = await recordAction(ctx, action, targetId);
  return ctx.reply(
    card(
      'İşlem tamamlandı',
      `${description}\n**Sebep:** ${safe(ctx.reason())}\n${id ? `**Kayıt:** #${id}` : 'İşlem uygulandı; veritabanı kaydı yazılamadı.'}`,
      { color: colors.success },
    ),
  );
}

const removeMember = (name, permission, capability, description) => ({
  name,
  description,
  category: 'Moderasyon',
  permission,
  botPermissions: [permission],
  options: [userOption(), reasonOption],
  usage: `${name} @üye [sebep]`,
  async execute(ctx) {
    const target = await ctx.target(name !== 'ban');
    const me = await ctx.botMember();
    if (target) assertHierarchy(ctx.member, target, me, ctx.guild, capability);
    else
      requireCondition(
        ![ctx.user.id, ctx.guild.ownerId, me.id].includes(ctx.args.uye),
        'Bu kullanıcıya işlem uygulanamaz.',
      );
    if (name === 'ban')
      await ctx.guild.members.ban(ctx.args.uye, {
        reason: ctx.auditReason(),
        deleteMessageSeconds: 0,
      });
    else await target.kick(ctx.auditReason());
    return success(
      ctx,
      name,
      ctx.args.uye,
      `<@${ctx.args.uye}> ${name === 'ban' ? 'yasaklandı' : 'sunucudan çıkarıldı'}.`,
    );
  },
});

export const moderationCommands = [
  removeMember('ban', P.BanMembers, 'bannable', 'Bir kullanıcıyı yasakla'),
  removeMember('kick', P.KickMembers, 'kickable', 'Bir üyeyi sunucudan çıkar'),
  {
    name: 'unban',
    description: 'Bir kullanıcının yasağını kaldır',
    category: 'Moderasyon',
    permission: P.BanMembers,
    botPermissions: [P.BanMembers],
    options: [userOption(), reasonOption],
    usage: 'unban kullanıcıID [sebep]',
    async execute(ctx) {
      await ctx.guild.members.unban(ctx.args.uye, ctx.auditReason());
      return success(
        ctx,
        'unban',
        ctx.args.uye,
        `<@${ctx.args.uye}> kullanıcısının yasağı kaldırıldı.`,
      );
    },
  },
  {
    name: 'mute',
    aliases: ['timeout'],
    description: 'Bir üyeye süreli iletişim kısıtlaması uygula',
    category: 'Moderasyon',
    permission: P.ModerateMembers,
    botPermissions: [P.ModerateMembers],
    options: [
      userOption(),
      {
        name: 'sure',
        description: 'Örnek: 10m, 2h, 1d (en fazla 28 gün)',
        type: 'string',
        required: true,
      },
      reasonOption,
    ],
    usage: 'mute @üye 10m [sebep]',
    async execute(ctx) {
      const duration = parseDuration(ctx.args.sure);
      const target = await ctx.target();
      assertHierarchy(ctx.member, target, await ctx.botMember(), ctx.guild, 'moderatable');
      await target.timeout(duration, ctx.auditReason());
      return success(
        ctx,
        'mute',
        target.id,
        `<@${target.id}> için ${safe(ctx.args.sure)} iletişim kısıtlaması uygulandı.`,
      );
    },
  },
  {
    name: 'unmute',
    description: 'İletişim kısıtlamasını kaldır',
    category: 'Moderasyon',
    permission: P.ModerateMembers,
    botPermissions: [P.ModerateMembers],
    options: [userOption(), reasonOption],
    usage: 'unmute @üye [sebep]',
    async execute(ctx) {
      const target = await ctx.target();
      assertHierarchy(ctx.member, target, await ctx.botMember(), ctx.guild, 'moderatable');
      await target.timeout(null, ctx.auditReason());
      return success(ctx, 'unmute', target.id, `<@${target.id}> iletişim kısıtlaması kaldırıldı.`);
    },
  },
  {
    name: 'warn',
    aliases: ['uyar'],
    description: 'Kalıcı bir uyarı kaydı oluştur',
    category: 'Moderasyon',
    permission: P.ModerateMembers,
    options: [userOption(), { ...reasonOption, required: true }],
    usage: 'warn @üye sebep',
    async execute(ctx) {
      const target = await ctx.target();
      assertHierarchy(ctx.member, target, await ctx.botMember(), ctx.guild);
      const id = ctx.app.store.addCase({
        guildId: ctx.guild.id,
        targetId: target.id,
        actorId: ctx.user.id,
        action: 'warn',
        reason: ctx.reason(),
      });
      await sendLog(
        ctx.app,
        ctx.guild,
        'moderation',
        `Uyarı #${id}`,
        `<@${target.id}> · Yetkili: <@${ctx.user.id}>\n${safe(ctx.reason())}`,
      );
      return ctx.reply(
        card(`Uyarı #${id}`, `<@${target.id}> için uyarı kaydedildi.\n${safe(ctx.reason())}`, {
          color: colors.warning,
        }),
      );
    },
  },
  {
    name: 'cases',
    aliases: ['sicil'],
    description: 'Bir üyenin son 10 moderasyon kaydını göster',
    category: 'Moderasyon',
    permission: P.ModerateMembers,
    options: [userOption()],
    usage: 'cases @üye',
    async execute(ctx) {
      const cases = ctx.app.store.cases(ctx.guild.id, ctx.args.uye);
      return ctx.reply(
        card(
          'Moderasyon geçmişi',
          cases
            .map(
              (item) =>
                `**#${item.id} · ${item.action}** · <t:${Math.floor(item.created_at / 1000)}:d>\n${safe(item.reason, 180)} · <@${item.actor_id}>`,
            )
            .join('\n\n') || 'Bu üye için kayıt bulunamadı.',
        ),
      );
    },
  },
  {
    name: 'sil',
    aliases: ['temizle', 'purge'],
    description: 'Son 14 gündeki mesajları toplu sil',
    category: 'Moderasyon',
    permission: P.ManageMessages,
    botPermissions: [P.ManageMessages, P.ReadMessageHistory],
    options: [integerOption('adet', 'Silinecek mesaj sayısı', 1, 100)],
    usage: 'sil 1-100',
    async execute(ctx) {
      requireCondition(
        typeof ctx.channel.bulkDelete === 'function',
        'Bu kanalda toplu silme kullanılamaz.',
      );
      const deleted = await ctx.channel.bulkDelete(ctx.args.adet, true);
      await recordAction(ctx, 'purge', ctx.channel.id, `${deleted.size} mesaj silindi`);
      const payload = card(
        'Kanal temizlendi',
        `**${deleted.size}** mesaj silindi. 14 günden eski mesajlar atlandı.`,
        { color: colors.success },
      );
      return ctx.source.author ? ctx.channel.send(payload) : ctx.reply(payload);
    },
  },
  {
    name: 'slowmode',
    description: 'Kanalın yavaş mod süresini ayarla',
    category: 'Moderasyon',
    permission: P.ManageChannels,
    botPermissions: [P.ManageChannels],
    options: [integerOption('saniye', '0 kapatır; en fazla 21600', 0, 21600)],
    usage: 'slowmode 0-21600',
    async execute(ctx) {
      requireCondition(
        typeof ctx.channel.setRateLimitPerUser === 'function',
        'Bu kanal yavaş modu desteklemiyor.',
      );
      await ctx.channel.setRateLimitPerUser(ctx.args.saniye, ctx.auditReason());
      return success(ctx, 'slowmode', ctx.channel.id, `Yavaş mod: **${ctx.args.saniye} saniye**.`);
    },
  },
  ...['lock', 'unlock'].map((name) => ({
    name,
    description:
      name === 'lock'
        ? 'Kanalı kilitle ve önceki izni sakla'
        : 'Kanalın önceki yazma iznini geri yükle',
    category: 'Moderasyon',
    permission: P.ManageChannels,
    botPermissions: [P.ManageRoles],
    options: [reasonOption],
    usage: `${name} [sebep]`,
    async execute(ctx) {
      requireCondition(
        ctx.channel.permissionOverwrites && !ctx.channel.isThread(),
        'Bu kanal türünde kilit kullanılamaz.',
      );
      return ctx.app.mutex.run(`lock:${ctx.channel.id}`, async () => {
        const key = `lock:${ctx.guild.id}:${ctx.channel.id}`;
        const previous = ctx.app.store.get(key);
        if (name === 'lock') {
          requireCondition(!previous, 'Bu kanal zaten Covenant tarafından kilitlenmiş.');
          const channel = await ctx.guild.channels.fetch(ctx.channel.id, { force: true });
          const overwrite = channel.permissionOverwrites.cache.get(ctx.guild.id);
          const value = overwrite?.allow.has(P.SendMessages)
            ? true
            : overwrite?.deny.has(P.SendMessages)
              ? false
              : null;
          ctx.app.store.set(key, { sendMessages: value });
          await channel.permissionOverwrites.edit(
            ctx.guild.id,
            { SendMessages: false },
            { reason: ctx.auditReason() },
          );
        } else {
          requireCondition(
            previous,
            'Kaydedilmiş kilit bulunamadı; kanal izinleri değiştirilmedi.',
          );
          await ctx.channel.permissionOverwrites.edit(
            ctx.guild.id,
            { SendMessages: previous.sendMessages },
            { reason: ctx.auditReason() },
          );
          ctx.app.store.delete(key);
        }
        return success(
          ctx,
          name,
          ctx.channel.id,
          name === 'lock'
            ? '@everyone yazma izni kapatıldı. Ayrı rol/üye izinleri geçerli kalır.'
            : 'Önceki @everyone yazma izni geri yüklendi.',
        );
      });
    },
  })),
];

export function parseDuration(input) {
  const match = /^(\d+)(s|m|h|d)$/i.exec(input || '');
  const duration = match
    ? Number(match[1]) * { s: 1000, m: 60000, h: 3600000, d: 86400000 }[match[2].toLowerCase()]
    : 0;
  requireCondition(
    Number.isSafeInteger(duration) && duration >= 1000 && duration <= 2419200000,
    'Süre: 1s–28d. Örnek: 10m, 2h, 1d.',
  );
  return duration;
}
