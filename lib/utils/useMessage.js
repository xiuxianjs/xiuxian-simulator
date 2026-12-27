import { prefixCommandData, prefixCommandFormat, prefixOutgoingCommands } from "./commandPrefix.js";
import { hasPublicNavigation } from "./publicNavigation.js";
import { compactButtonSpacing } from "./compactButtonSpacing.js";
import { isDetailedTimingEvent, measureTransportStage } from "./transportTiming.js";
import { manualCommandLinks } from "./manualCommandLinks.js";
import { filterFeatureFormat, filterOutgoingFeatures, presentationCommandFilter } from "./featureVisibility.js";
import { Format, getCurrentEvent, useMessage as useMessage$1 } from "alemonjs";

//#region src/utils/useMessage.ts
/** Preserve SDK results and retries; measure the actual send promise, including void callers. */
function timedMessageClient(message, traceEvent = getCurrentEvent(), scope = "business", prepared) {
	return {
		...message,
		edit: (params) => message.edit({
			...params,
			format: prefixCommandData(params.format)
		}),
		send: async (params) => {
			const wholeMenu = scope === "navigation";
			const outgoing = Array.isArray(params) ? params : params?.format;
			const nodes = outgoing instanceof Format ? outgoing.value : outgoing;
			let allowed;
			if (wholeMenu || nodes && hasPublicNavigation(nodes)) allowed = isDetailedTimingEvent(traceEvent) ? await measureTransportStage("presentation.access", () => presentationCommandFilter(traceEvent), traceEvent) : await presentationCommandFilter(traceEvent);
			const filter = (value) => {
				const format = value instanceof Format ? value : Format.create();
				if (Array.isArray(value)) format.value.push(...value);
				const visible = filterFeatureFormat(format, allowed, wholeMenu);
				const result = manualCommandLinks(prefixCommandFormat(compactButtonSpacing(visible)));
				prepared?.(result);
				return Array.isArray(value) ? result.value : result;
			};
			const filtered = Array.isArray(params) ? filter(params) : params ? {
				...params,
				...params.format ? { format: filter(params.format) } : {},
				...params.content ? { content: prefixOutgoingCommands(wholeMenu && allowed ? filterOutgoingFeatures(params.content, allowed) : params.content) } : {}
			} : params;
			return measureTransportStage("platform.send", () => message.send(filtered), traceEvent);
		}
	};
}
const useMessage = (event, scope = "business", prepared) => {
	const [message] = useMessage$1(event);
	return [timedMessageClient(message, event ?? getCurrentEvent(), scope, prepared)];
};

//#endregion
export { timedMessageClient, useMessage };