import { Events } from 'discord.js';
import { sendLog } from '../services/audit.js';
import { safe } from '../ui/card.js';

export function registerLogging(app, on) {
  const listen = (event, guildOf, category, render) =>
    on(event, async (...args) => {
      const guild = guildOf(...args);
      if (guild?.id !== app.config.guildId) return;
      const result = render(...args);
      if (result) await sendLog(app, guild, category, ...result);
    });
  listen(
    Events.GuildMemberAdd,
    (member) => member.guild,
    'members',
    (member) => [
      'Üye katıldı',
      `<@${member.id}>\n**Hesap oluşturulma:** <t:${Math.floor(member.user.createdTimestamp / 1000)}:D>`,
    ],
  );
  listen(
    Events.GuildMemberRemove,
    (member) => member.guild,
    'members',
    (member) => ['Üye ayrıldı', `${safe(member.user?.tag)} · \`${member.id}\``],
  );
  listen(
    Events.GuildMemberUpdate,
    (_, member) => member.guild,
    'roles',
    (before, after) => {
      const added = after.roles.cache.filter((role) => !before.roles.cache.has(role.id));
      const removed = before.roles.cache.filter((role) => !after.roles.cache.has(role.id));
      const nickname = before.nickname !== after.nickname;
      if (!added.size && !removed.size && !nickname) return null;
      return [
        'Üye güncellendi',
        `<@${after.id}>\n${added.size ? `**Eklenen:** ${added.map((role) => `<@&${role.id}>`).join(', ')}\n` : ''}${removed.size ? `**Kaldırılan:** ${removed.map((role) => safe(role.name)).join(', ')}\n` : ''}${nickname ? `**Takma ad:** ${safe(before.nickname)} → ${safe(after.nickname)}` : ''}`,
      ];
    },
  );
  listen(
    Events.MessageDelete,
    (message) => message.guild,
    'messages',
    (message) => {
      if (message.author?.bot) return null;
      return [
        'Mesaj silindi',
        `**Kanal:** <#${message.channelId}>\n**Yazar:** ${message.author ? `<@${message.author.id}>` : 'Önbellekte yok'}\n**Mesaj ID:** \`${message.id}\`\n${message.content ? safe(message.content, 1200) : 'İçerik önbellekte yok veya mesaj yalnızca ek içeriyordu.'}`,
      ];
    },
  );
  listen(
    Events.MessageBulkDelete,
    (_, channel) => channel.guild,
    'messages',
    (messages, channel) => [
      'Toplu mesaj silme',
      `<#${channel.id}> · **${messages.size}** mesaj silindi.`,
    ],
  );
  listen(
    Events.MessageUpdate,
    (_, message) => message.guild,
    'messages',
    (before, after) => {
      if (
        after.author?.bot ||
        before.content === after.content ||
        after.content === null ||
        after.content === undefined
      )
        return null;
      return [
        'Mesaj düzenlendi',
        `<#${after.channelId}> · ${after.author ? `<@${after.author.id}>` : 'Bilinmeyen yazar'}\n**Önce:** ${before.content ? safe(before.content, 1000) : 'Önbellekte yok'}\n**Sonra:** ${safe(after.content, 1000)}`,
      ];
    },
  );
  listen(
    Events.VoiceStateUpdate,
    (_, state) => state.guild,
    'voice',
    (before, after) => {
      if (
        before.channelId === after.channelId &&
        before.serverMute === after.serverMute &&
        before.serverDeaf === after.serverDeaf
      )
        return null;
      return [
        'Ses durumu güncellendi',
        `<@${after.id}>\n**Önce:** ${before.channelId ? `<#${before.channelId}>` : 'Bağlı değil'}\n**Sonra:** ${after.channelId ? `<#${after.channelId}>` : 'Bağlı değil'}\n**Sunucu susturma:** ${after.serverMute ? 'Açık' : 'Kapalı'} · **Sağırlaştırma:** ${after.serverDeaf ? 'Açık' : 'Kapalı'}`,
      ];
    },
  );
  for (const [event, label] of [
    [Events.ChannelCreate, 'Kanal oluşturuldu'],
    [Events.ChannelDelete, 'Kanal silindi'],
  ])
    listen(
      event,
      (channel) => channel.guild,
      'channels',
      (channel) => [
        label,
        `**${safe(channel.name)}** · \`${channel.id}\`\n**Tür:** ${channel.type}`,
      ],
    );
  listen(
    Events.ChannelUpdate,
    (_, channel) => channel.guild,
    'channels',
    (before, after) => {
      if (
        before.name === after.name &&
        before.parentId === after.parentId &&
        before.topic === after.topic &&
        JSON.stringify(before.permissionOverwrites?.cache.toJSON()) ===
          JSON.stringify(after.permissionOverwrites?.cache.toJSON())
      )
        return null;
      return [
        'Kanal güncellendi',
        `<#${after.id}>\n**Ad:** ${safe(before.name)} → ${safe(after.name)}\nKanal özellikleri veya izinleri değişti.`,
      ];
    },
  );
  for (const [event, label] of [
    [Events.GuildRoleCreate, 'Rol oluşturuldu'],
    [Events.GuildRoleDelete, 'Rol silindi'],
  ])
    listen(
      event,
      (role) => role.guild,
      'roles',
      (role) => [label, `**${safe(role.name)}** · \`${role.id}\``],
    );
  listen(
    Events.GuildRoleUpdate,
    (_, role) => role.guild,
    'roles',
    (before, after) => {
      if (
        before.name === after.name &&
        before.color === after.color &&
        before.permissions.bitfield === after.permissions.bitfield &&
        before.position === after.position
      )
        return null;
      return [
        'Rol güncellendi',
        `<@&${after.id}>\n**Ad:** ${safe(before.name)} → ${safe(after.name)}\n**Yetkiler:** \`${before.permissions.bitfield}\` → \`${after.permissions.bitfield}\``,
      ];
    },
  );
  for (const [event, label] of [
    [Events.GuildBanAdd, 'Kullanıcı yasaklandı'],
    [Events.GuildBanRemove, 'Yasak kaldırıldı'],
  ])
    listen(
      event,
      (ban) => ban.guild,
      'moderation',
      (ban) => [label, `<@${ban.user.id}> · ${safe(ban.user.tag)}`],
    );
  listen(
    Events.GuildUpdate,
    (_, guild) => guild,
    'channels',
    (before, after) => {
      if (
        before.name === after.name &&
        before.vanityURLCode === after.vanityURLCode &&
        before.icon === after.icon
      )
        return null;
      return [
        'Sunucu güncellendi',
        `**Ad:** ${safe(before.name)} → ${safe(after.name)}\n**Özel davet:** ${safe(before.vanityURLCode)} → ${safe(after.vanityURLCode)}`,
      ];
    },
  );
  for (const [event, label] of [
    [Events.GuildEmojiCreate, 'Emoji eklendi'],
    [Events.GuildEmojiDelete, 'Emoji silindi'],
    [Events.GuildStickerCreate, 'Çıkartma eklendi'],
    [Events.GuildStickerDelete, 'Çıkartma silindi'],
  ])
    listen(
      event,
      (item) => item.guild,
      'channels',
      (item) => [label, `${safe(item.name)} · \`${item.id}\``],
    );
  for (const [event, label] of [
    [Events.InviteCreate, 'Davet oluşturuldu'],
    [Events.InviteDelete, 'Davet silindi'],
  ])
    listen(
      event,
      (invite) => invite.guild,
      'channels',
      (invite) => [label, `**Kanal:** <#${invite.channelId}>\n**Kod:** ${safe(invite.code)}`],
    );
}
