import { ResultCode, useMedia, type ActionContext } from 'alemonjs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spiritPetPortraitPath } from './portraits';

export async function uploadSpiritPetPortrait(context: ActionContext, species: unknown, bloodline: unknown) {
  const portrait = context.Platform === 'qq-bot' ? spiritPetPortraitPath(species, bloodline) : undefined;

  if (!portrait) { return; }

  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    const [media] = useMedia(context);
    const filePath = portrait.startsWith('file:') ? fileURLToPath(portrait) : portrait;
    const uploaded = await Promise.race([
      media.upload({ type: 'image', usage: 'markdown', filePath, name: basename(filePath) }),
      new Promise<undefined>(resolve => { timer = setTimeout(() => resolve(undefined), 1200); })
    ]);

    if (uploaded?.code === ResultCode.Ok && uploaded.data?.reference?.startsWith('qqbot-media://image/v1/')) {
      return { url: uploaded.data.reference, width: 192, height: 192 };
    }
  } catch {
    // Portraits are optional; the caller can send the same card as text.
  } finally {
    clearTimeout(timer);
  }
}
