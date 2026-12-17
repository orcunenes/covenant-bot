import { ButtonStyle, StringSelectMenuBuilder } from 'discord.js';
import { card, row, button, safe } from './card.js';

export function rolePanel(menu) {
  const select = new StringSelectMenuBuilder()
    .setCustomId(`roles:${menu.key}`)
    .setPlaceholder('Rollerini seç veya seçimi temizle')
    .setMinValues(0)
    .setMaxValues(menu.multiple ? menu.roles.length : 1)
    .addOptions(menu.roles.map(({ id, label }) => ({ label, value: id })));
  return card(
    menu.title,
    `İstediğin rolleri aşağıdan seç. ${menu.multiple ? 'Birden fazla rol seçebilirsin.' : 'Bir rol seçebilirsin.'}\nHer seçim bu kategorideki önceki seçiminin yerini alır. Boş seçim rolleri kaldırır.`,
    { rows: [row(select)] },
  );
}

export function ticketPanel() {
  return card(
    'Covenant • Destek merkezi',
    'Bir sorunun, önerin veya bildirmek istediğin bir durum mu var?\n\n**Özel bir destek odası aç.**\nKonuşmanı sen, destek ekibi ve sunucu yöneticileri görebilir.\nAynı anda bir açık talebin olabilir.',
    { rows: [row(button('ticket:open', 'Destek talebi oluştur', ButtonStyle.Primary))] },
  );
}

export function marriageCard(request, id) {
  return card(
    'Birlikte bir hikâye?',
    `<@${request.from}> ve <@${request.to}> için eğlencelik evlilik teklifi.\n\n${safe(request.text || 'Kararı teklif edilen kişi verir. 2 dakika içinde yanıtla.')}`,
    {
      rows: [
        row(
          button(`marry:${id}:accept`, 'Kabul ediyorum', ButtonStyle.Success),
          button(`marry:${id}:decline`, 'Hayır, teşekkürler', ButtonStyle.Secondary),
        ),
      ],
    },
  );
}
