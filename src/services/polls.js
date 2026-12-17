import { randomBytes } from 'node:crypto';
import { ButtonStyle } from 'discord.js';
import { requireCondition } from '../core/errors.js';
import { card, row, button, safe, colors } from '../ui/card.js';

export const pollKey = (guildId, id) => `poll:${guildId}:${id}`;

export function newPoll(guildId, creatorId, question, options) {
  requireCondition(
    options.length >= 2 && options.length <= 5,
    '2–5 seçenek gir; seçenekleri | ile ayır.',
  );
  requireCondition(
    options.every((option) => option.length >= 1 && option.length <= 80),
    'Seçenekler 1–80 karakter olmalı.',
  );
  requireCondition(
    new Set(options.map((option) => option.toLocaleLowerCase('tr'))).size === options.length,
    'Seçenekler farklı olmalı.',
  );
  return {
    id: randomBytes(6).toString('hex'),
    guildId,
    creatorId,
    question,
    options,
    votes: {},
    closed: false,
    createdAt: Date.now(),
  };
}

export function castVote(poll, userId, option) {
  requireCondition(!poll.closed, 'Bu anket kapatılmış.');
  requireCondition(
    Number.isInteger(option) && option >= 0 && option < poll.options.length,
    'Geçersiz anket seçeneği.',
  );
  return { ...poll, votes: { ...poll.votes, [userId]: option } };
}

export function pollCard(poll) {
  const total = Object.keys(poll.votes).length;
  const lines = poll.options.map((label, index) => {
    const count = Object.values(poll.votes).filter((vote) => vote === index).length;
    const percent = total ? Math.round((count / total) * 100) : 0;
    const blocks = Math.round(percent / 10);
    return `**${index + 1}. ${safe(label)}**\n${'▰'.repeat(blocks)}${'▱'.repeat(10 - blocks)}  ${count} oy · %${percent}`;
  });
  const buttons = poll.options.map((_, index) =>
    button(`poll:vote:${poll.id}:${index}`, `${index + 1}`, ButtonStyle.Primary).setDisabled(
      poll.closed,
    ),
  );
  return card(
    poll.closed ? 'Anket sonuçları' : 'Topluluğun sözü',
    `### ${safe(poll.question, 250)}\n${lines.join('\n\n')}\n\n**${total}** katılımcı · <@${poll.creatorId}>`,
    {
      color: poll.closed ? colors.success : colors.primary,
      rows: [
        row(...buttons),
        row(
          button(`poll:close:${poll.id}`, 'Anketi kapat', ButtonStyle.Secondary).setDisabled(
            poll.closed,
          ),
        ),
      ],
      footer: 'Her üye bir oy • Fikrini değiştirmek için yeniden seç',
    },
  );
}
