import type { ActionContext } from 'alemonjs';
import { buildBubble, type BubbleAction } from '@src/response/presentation';
import { readSpiritPetPortrait } from '@src/api/bot/spirit-pet-portraits';

export async function spiritPetEncounterCard(
  event: ActionContext,
  card: {
    title: string;
    name: string;
    species: unknown;
    bloodline: number;
    id?: number;
    lines: string[];
    choices: BubbleAction[];
    footer?: BubbleAction[];
  },
  isPrivate: boolean
) {
  const image = await readSpiritPetPortrait(event, card.species, card.bloodline);
  const bloodline = ['', '凡', '灵', '珍', '奇', '神'][card.bloodline] || '未知';

  return buildBubble({
    isPrivate, bid: event.UserId, bar: false,
    title: card.title, image,
    sections: [{ title: card.name, id: card.id, lines: [...card.lines, `先天血脉：${bloodline}`] }],
    keyboard: card.choices.length ? [card.choices] : undefined,
    footer: card.footer
  });
}
