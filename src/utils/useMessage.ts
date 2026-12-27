import { prefixCommandFormat, prefixOutgoingCommands, prefixCommandData } from './commandPrefix';
import { Format, getCurrentEvent, useMessage as useFrameworkMessage, type DataEnums } from 'alemonjs';
import { hasPublicNavigation } from './publicNavigation';
import { compactButtonSpacing } from './compactButtonSpacing';
import { manualCommandLinks } from './manualCommandLinks';
import { filterFeatureFormat, filterOutgoingFeatures, presentationCommandFilter } from './featureVisibility';
import { isDetailedTimingEvent, measureTransportStage } from './transportTiming';

type MessageScope = 'business' | 'navigation';
type MessageClient = ReturnType<typeof useFrameworkMessage>[0];

/** Preserve SDK results and retries; measure the actual send promise, including void callers. */
export function timedMessageClient(
  message: MessageClient,
  traceEvent: Parameters<typeof measureTransportStage>[2] = getCurrentEvent(),
  scope: MessageScope = 'business',
  prepared?: (format: Format) => void
): MessageClient {
  return {
    ...message,
    edit: params => message.edit({ ...params, format: prefixCommandData(params.format) }),
    send: async params => {
      const wholeMenu = scope === 'navigation';
      const outgoing = Array.isArray(params) ? params : params?.format;
      const nodes = outgoing instanceof Format ? outgoing.value : outgoing;
      let allowed: Awaited<ReturnType<typeof presentationCommandFilter>> | undefined;

      if (wholeMenu || (nodes && hasPublicNavigation(nodes))) {
        allowed = isDetailedTimingEvent(traceEvent)
          ? await measureTransportStage('presentation.access', () => presentationCommandFilter(traceEvent), traceEvent)
          : await presentationCommandFilter(traceEvent);
      }
      const filter = (value: Format | DataEnums[]) => {
        const format = value instanceof Format ? value : Format.create();

        if (Array.isArray(value)) {
          format.value.push(...value);
        }
        const visible = filterFeatureFormat(format, allowed, wholeMenu);
        const result = manualCommandLinks(prefixCommandFormat(compactButtonSpacing(visible)));

        prepared?.(result);

        return Array.isArray(value) ? result.value : result;
      };
      const filtered = Array.isArray(params)
        ? (filter(params) as DataEnums[])
        : params
          ? {
              ...params,
              ...(params.format ? { format: filter(params.format) } : {}),
              ...(params.content
                ? { content: prefixOutgoingCommands(wholeMenu && allowed ? filterOutgoingFeatures(params.content, allowed) : params.content) }
                : {})
            }
          : params;

      return measureTransportStage('platform.send', () => message.send(filtered), traceEvent);
    }
  };
}

// Only full directory pages opt into filtering the entire message.
export const useMessage = (event?: Parameters<typeof useFrameworkMessage>[0], scope: MessageScope = 'business', prepared?: (format: Format) => void) => {
  const [message] = useFrameworkMessage(event);

  return [timedMessageClient(message, event ?? getCurrentEvent(), scope, prepared)] as const;
};
