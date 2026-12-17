import { MessageFlags } from 'discord.js';
import { card } from '../ui/card.js';
import { requireCondition } from './errors.js';

export function createContext(app, source, args = {}, command) {
  const interaction = typeof source.isChatInputCommand === 'function';
  const ctx = {
    app,
    source,
    args,
    command,
    guild: source.guild,
    channel: source.channel,
    user: interaction ? source.user : source.author,
    member: source.member,
    async defer() {
      if (interaction && !source.deferred && !source.replied)
        await source.deferReply({ flags: MessageFlags.Ephemeral });
    },
    async reply(payload) {
      const body = typeof payload === 'string' ? card('Covenant', payload) : payload;
      if (!interaction) return source.reply(body);
      if (source.deferred) return source.editReply(body);
      return source[source.replied ? 'followUp' : 'reply']({
        ...body,
        flags: body.flags | MessageFlags.Ephemeral,
      });
    },
    async target(required = true) {
      const id = ctx.args.uye || ctx.user.id;
      const member = await ctx.guild.members.fetch({ user: id, force: true }).catch((error) => {
        if (error.code === 10007) return null;
        throw error;
      });
      requireCondition(!required || member, 'Üye sunucuda bulunamadı.');
      return member;
    },
    async botMember() {
      return ctx.guild.members.fetchMe({ force: true });
    },
    reason() {
      return ctx.args.sebep || 'Sebep belirtilmedi.';
    },
    auditReason() {
      return `${ctx.user.id} | ${ctx.reason()}`.slice(0, 512);
    },
  };
  return ctx;
}
