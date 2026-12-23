import { getCommandErrorMessage } from '@src/utils/commandError';
import type { BackendMeditationEnd } from '@src/api/bot/meditation';
import { logger } from 'alemonjs';
import { settleBackendMeditation, type BackendRequestContext } from '@src/api';

type MeditationEndResult =
  | {
      code: 'OK';
      data: BackendMeditationEnd;
    }
  | { code: 'LOAD_FAILED'; data: { message: string } };

export default async function App(params: {
  load?: () => ReturnType<typeof settleBackendMeditation>;
  uid: number;
  bid?: string;
  messageText?: string;
  request?: BackendRequestContext;
}): Promise<MeditationEndResult> {
  try {
    if (!params.bid) {
      throw new Error('闭关结算请求缺少平台身份');
    }

    return { code: 'OK', data: params.load ? await params.load() : await settleBackendMeditation(params.bid, params.uid, params.request, params.messageText) };
  } catch (error) {
    logger.error('[出关] 错误:', { requestId: params.request?.requestId, error });

    return { code: 'LOAD_FAILED', data: { message: getCommandErrorMessage(error) } };
  }
}
