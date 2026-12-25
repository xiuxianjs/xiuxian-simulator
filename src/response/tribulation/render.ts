import { buildBubble } from '@src/response/presentation/bubble';
import type { BubbleSection } from '@src/response/presentation/sections';
import type { TribulationPanel } from '@src/response-apps/tribulation/app';

export function renderTribulationPanel(panel: TribulationPanel, params: { isPrivate: boolean; bid?: string }) {
  const sections: BubbleSection[] =
    panel.sections.length > 0
      ? panel.sections.map(section => ({ lines: section.lines, actions: section.buttons }))
      : [{ plain: true, lines: [panel.emptyText ?? ''] }];

  return buildBubble({ ...params, title: panel.title, header: panel.header, sections, nav: panel.nav, footer: panel.footer });
}
