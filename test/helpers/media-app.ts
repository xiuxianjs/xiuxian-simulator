import { createResult, ResultCode } from 'alemonjs';
import { createTestApp as createApp } from 'alemonjs/testing';

// QQ fixtures can upload images for the current conversation. Tests may override this per app.
export function createTestApp(options?: Parameters<typeof createApp>[0]) {
  const app = createApp(options);

  app.actions.on('media.resource.capabilities', () => [
    createResult(ResultCode.Ok, 'fixture', {
      usages: { message: { available: true, upload: true, scope: 'conversation' } }
    })
  ]);

  return app;
}
