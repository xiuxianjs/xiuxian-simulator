import { ResultCode, useMedia, type ActionContext } from 'alemonjs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spiritPetPortraitPath } from './portraits';

export async function uploadSpiritPetPortrait(
  context: ActionContext,
  species: unknown,
  bloodline: unknown,
  style: 'static' | 'animated' = 'static'
) {
  if (context.Platform !== 'qq-bot') { return; }

  if (style === 'animated') {
    const animation = spiritPetPortraitPath(species, bloodline, 'animated');
    const url = animation && await uploadPortraitFile(context, animation);

    if (url) { return { url, width: 192, height: 166 }; }
  }

  const portrait = spiritPetPortraitPath(species, bloodline);
  const url = portrait && await uploadPortraitFile(context, portrait);

  if (url) { return { url, width: 192, height: 192 }; }
}

async function uploadPortraitFile(context: ActionContext, portrait: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    const [media] = useMedia(context);
    const filePath = portrait.startsWith('file:') ? fileURLToPath(portrait) : portrait;
    const uploaded = await Promise.race([
      media.upload({ type: 'image', usage: 'markdown', filePath, name: basename(filePath) }),
      new Promise<undefined>(resolve => { timer = setTimeout(() => resolve(undefined), 1200); })
    ]);

    if (uploaded?.code === ResultCode.Ok && uploaded.data?.reference?.startsWith('qqbot-media://image/v1/')) {
      return uploaded.data.reference;
    }
  } catch {
    // Portraits are optional; the caller can send the same card as text.
  } finally {
    clearTimeout(timer);
  }
}
