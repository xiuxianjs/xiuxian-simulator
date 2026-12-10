import { ImageCache } from '@src/utils/imageCdn';
import { ResultCode, useMedia, type ActionContext } from 'alemonjs';
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spiritPetPortraitPath } from './portraits';

const recoveredQQPortraits = new Map<string, { url: string; expiresAt: number }>();

export function uploadSpiritPetPortrait(context: ActionContext, species: unknown, bloodline: unknown) {
  const filePath = portraitFilePath(context, species, bloodline);

  return filePath ? uploadQQPortrait(context, filePath) : Promise.resolve(undefined);
}

export async function uploadHomeSpiritPetPortrait(context: ActionContext, species: unknown, bloodline: unknown) {
  const filePath = portraitFilePath(context, species, bloodline);

  if (!filePath) { return; }

  const key = `${context.BotId}:${filePath}`;
  const recovered = context.BotId ? recoveredQQPortraits.get(key) : undefined;

  if (recovered && recovered.expiresAt > Date.now()) { return { url: recovered.url, width: 192, height: 192 }; }

  // The build includes the asset's content hash in its filename.
  const cache = ImageCache.create({ key: `home:pet:${filePath}`, md5Key: filePath });
  const cached = await cache.getURL();

  if (cached) { return { url: cached, width: 192, height: 192 }; }

  const uploaded = await uploadQQPortrait(context, filePath);

  if (uploaded) { return uploaded; }

  // A restart empties the adapter cache, but QQ retains the bot's materials.
  const material = await withinPortraitDeadline(() => findQQPortrait(context, basename(filePath)), 1200);

  if (material) {
    if (context.BotId) {
      const refreshAt = Date.now() + 5 * 60_000;

      recoveredQQPortraits.set(key, {
        url: material.reference,
        expiresAt: Math.min(material.expiration?.expiresAt ?? refreshAt, refreshAt)
      });
    }
    return { url: material.reference, width: 192, height: 192 };
  }

  // Serve the packaged PNG from the game CDN if QQ has no matching material.
  const url = await withinPortraitDeadline(
    () => cache.getOrCreate(async () => cache.uploadImage({ img: await readFile(filePath) })),
    2500
  );

  if (url) { return { url, width: 192, height: 192 }; }
}

async function findQQPortrait(context: ActionContext, fileName: string) {
  const [media] = useMedia(context);
  let cursor: string | undefined;

  // QQ limits the library to 100 images. Bound the requests in case pagination stalls.
  for (let page = 0; page < 10; page++) {
    const result = await media.list({ usage: 'markdown', cursor });

    if (result.code !== ResultCode.Ok || !result.data) { return; }

    const match = result.data.Items.find(item =>
      item.name === fileName && item.reference.startsWith('qqbot-media://image/v1/') &&
      (item.expiration?.expiresAt === undefined || item.expiration.expiresAt > Date.now())
    );

    if (match) { return match; }
    if (!result.data.NextCursor || result.data.NextCursor === cursor) { return; }

    cursor = result.data.NextCursor;
  }
}

function portraitFilePath(context: ActionContext, species: unknown, bloodline: unknown) {
  const portrait = context.Platform === 'qq-bot' ? spiritPetPortraitPath(species, bloodline) : undefined;

  if (portrait) { return portrait.startsWith('file:') ? fileURLToPath(portrait) : portrait; }
}

async function uploadQQPortrait(context: ActionContext, filePath: string) {
  const uploaded = await withinPortraitDeadline(
    () => {
      const [media] = useMedia(context);

      return media.upload({ type: 'image', usage: 'markdown', filePath, name: basename(filePath) });
    },
    1200
  );

  if (uploaded?.code === ResultCode.Ok && uploaded.data?.reference?.startsWith('qqbot-media://image/v1/')) {
    return { url: uploaded.data.reference, width: 192, height: 192 };
  }
}

async function withinPortraitDeadline<T>(operation: () => Promise<T>, timeoutMs: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      operation(),
      new Promise<undefined>(resolve => { timer = setTimeout(() => resolve(undefined), timeoutMs); })
    ]);
  } catch {
    // Portraits are optional; the caller can send the same card as text.
  } finally {
    clearTimeout(timer);
  }
}
