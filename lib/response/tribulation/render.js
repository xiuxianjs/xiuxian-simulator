import { buildBubble } from "../presentation/bubble.js";

//#region src/response/tribulation/render.ts
function renderTribulationPanel(panel, params) {
	const sections = panel.sections.length > 0 ? panel.sections.map((section) => ({
		lines: section.lines,
		actions: section.buttons
	})) : [{
		plain: true,
		lines: [panel.emptyText ?? ""]
	}];
	return buildBubble({
		...params,
		title: panel.title,
		header: panel.header,
		sections,
		nav: panel.nav,
		footer: panel.footer
	});
}

//#endregion
export { renderTribulationPanel };