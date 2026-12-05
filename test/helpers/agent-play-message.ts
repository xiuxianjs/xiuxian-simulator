import { registerExpose } from 'alemonjs';
import { conversationLifecycle } from '../../src/agent-play/lifecycle';

export const createAgentPlayMessageHandler = (handleConversation: () => Promise<void>) => async () => {
  registerExpose('xiuxian-game', [conversationLifecycle]);
  await handleConversation();
};
