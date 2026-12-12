import type { ActionContext } from 'alemonjs';
import { assertChannelRobotEvent, getBackendConfig } from './config';

type PortraitContext = Pick<ActionContext, 'Platform' | 'BotId' | 'Target'>;
type SpiritPetPortrait = { species: string; bloodline: number; imageUrl: string };

function parsePortrait(value: unknown): SpiritPetPortrait | undefined {
  if (!value || typeof value !== 'object') {
    return;
  }
  const { species, bloodline, imageUrl } = value as Partial<SpiritPetPortrait>;

  if (typeof species !== 'string' || !species || typeof bloodline !== 'number' ||
      !Number.isInteger(bloodline) || bloodline < 1 || bloodline > 5 ||
      typeof imageUrl !== 'string' || imageUrl.length > 2048) {
    return;
  }

  try {
    const url = new URL(imageUrl);

    if (url.protocol === 'https:' && url.hostname && !url.username && !url.password) {
      // A closing parenthesis in a URL must not end the QQ Markdown image.
      return { species, bloodline, imageUrl: url.href.replace(/[()]/g, char => char === '(' ? '%28' : '%29') };
    }
  } catch {
    // Ignore a malformed optional image without dropping other portraits.
  }
}

export async function readSpiritPetPortraits(context: PortraitContext): Promise<SpiritPetPortrait[]> {
  if (context.Platform !== 'qq-bot') {
    return [];
  }

  try {
    assertChannelRobotEvent({ ...context, Platform: context.Platform });
    const { url, apiBase, robotAuthToken, timeoutMs } = getBackendConfig();

    if (!url || !robotAuthToken) {
      return [];
    }
    const response = await fetch(`${url}${apiBase}/v1/robot/spirit-pet-portraits`, {
      headers: { Authorization: `Bearer ${robotAuthToken}` },
      redirect: 'error',
      signal: AbortSignal.timeout(Math.min(timeoutMs, 1200))
    });

    if (response.ok) {
      const envelope = await response.json() as { data?: unknown };

      if (Array.isArray(envelope?.data)) {
        return envelope.data.map(parsePortrait).filter(portrait => portrait !== undefined);
      }
    }
  } catch {
    // Older servers and temporary lookup failures still allow text-only cards.
  }

  return [];
}

export function spiritPetPortraitImage(rows: readonly SpiritPetPortrait[], species: unknown, bloodline: unknown) {
  const image = rows.find(row => row.species === species && row.bloodline === bloodline);

  if (image) {
    return { url: image.imageUrl, width: 192, height: 192 };
  }
}

export async function readSpiritPetPortrait(context: PortraitContext, species: unknown, bloodline: unknown) {
  if (typeof species !== 'string' || !species || typeof bloodline !== 'number' || !Number.isInteger(bloodline) || bloodline < 1 || bloodline > 5) {
    return;
  }

  return spiritPetPortraitImage(await readSpiritPetPortraits(context), species, bloodline);
}
