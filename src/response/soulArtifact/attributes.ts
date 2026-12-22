import type { BubbleSection } from '@src/response/presentation/sections';
import type { SoulArtifactOverviewDisplayItem } from '@src/api/bot/soul-artifact-overview-queries';
import { soulArtifactActions } from '@src/response/soulArtifact/capabilities';
import { addOptions } from '@src/utils/messageHelper';
import { recoveryEffectsMarkdown } from '@src/utils/resourceRecoveryDisplay';
import { recoveryEffectText } from '@src/api/schemas/resource-recovery';
import { Format, type FormatMarkDown } from 'alemonjs';

const upgradeCommand = '/本命物升级';
const washCommand = '/本命物洗涤';

export function appendSoulArtifactOverview(md: FormatMarkDown, artifact: SoulArtifactOverviewDisplayItem) {
  const actions = soulArtifactActions(artifact.capabilities);
  const upgrade = actions.find(action => action.command === upgradeCommand);
  const wash = actions.find(action => action.command === washCommand);

  if (!artifact.isEquipped) {
    md.addText(`状态：${artifact.statusText}`).addNewline();
  }

  md.addText(`定位：${artifact.category} · ${artifact.positioning}`).addNewline();
  md.addText(`等级：${artifact.level}`);
  if (upgrade) {
    addOptions(md, [{ ...upgrade, label: '升级' }], undefined, false);
  }
  md.addNewline();
  md.addText(`洗涤：${artifact.washCount} 次（${artifact.washQuality}）`).addNewline();

  const attributes = Format.createMarkdown().addBold('基础属性').addNewline().addNewline();

  for (const panel of artifact.basePanels) {
    attributes.addText(`${panel.name}：${panel.value > 0 ? '+' : ''}${panel.value}`).addNewline();
  }
  if (!artifact.basePanels.length) {
    attributes.addText('暂无基础属性').addNewline();
  }
  attributes.addNewline().addBold('词条属性');
  if (wash) {
    addOptions(attributes, [{ ...wash, label: '洗涤' }], undefined, false);
  }
  attributes.addNewline().addNewline();

  if (artifact.panels.length) {
    attributes.addText('已洗值 / 上限');
    for (const panel of artifact.panels) {
      const unit = panel.isPercent ? '%' : '';

      attributes.addNewline().addText(`${panel.name}（${panel.affixTypeName}）：${panel.washBonus}${unit} / ${panel.washCap}${unit}`);
    }
  } else {
    attributes.addText('暂无已显现词条');
  }

  md.addBlockquote(attributes).addNewline();

  if (artifact.recoveryEffects?.length) {
    md.addBlockquote(recoveryEffectsMarkdown(artifact.recoveryEffects)).addNewline();
  }

  addOptions(md, [...actions.filter(action => action !== upgrade && action !== wash), { label: '储物袋', command: '/储物袋 本命' }]);
}

export function soulArtifactOverviewSections(artifact: SoulArtifactOverviewDisplayItem): BubbleSection[] {
  const actions = soulArtifactActions(artifact.capabilities);
  const upgrade = actions.find(action => action.command === upgradeCommand);
  const wash = actions.find(action => action.command === washCommand);
  const topLines: string[] = [];
  const topActions: { label: string; command: string }[][] = [];
  const pushTop = (line: string, lineActions: { label: string; command: string }[] = []) => {
    topLines.push(line);
    topActions.push(lineActions);
  };

  if (!artifact.isEquipped) {
    pushTop(`状态：${artifact.statusText}`);
  }
  pushTop(`定位：${artifact.category} · ${artifact.positioning}`);
  pushTop(`等级：${artifact.level}`, upgrade ? [{ ...upgrade, label: '升级' }] : []);
  pushTop(`洗涤：${artifact.washCount} 次（${artifact.washQuality}）`);
  const sections: BubbleSection[] = [{ lines: topLines, lineActions: topActions }];
  const attrLines: (string | { bold: string })[] = [{ bold: '基础属性' }];
  const attrActions: { label: string; command: string }[][] = [[]];

  for (const panel of artifact.basePanels) {
    attrLines.push(`${panel.name}：${panel.value > 0 ? '+' : ''}${panel.value}`);
    attrActions.push([]);
  }
  if (!artifact.basePanels.length) {
    attrLines.push('暂无基础属性');
    attrActions.push([]);
  }
  attrLines.push({ bold: '词条属性' });
  attrActions.push(wash ? [{ ...wash, label: '洗涤' }] : []);

  if (artifact.panels.length) {
    attrLines.push('已洗值 / 上限');
    attrActions.push([]);
    for (const panel of artifact.panels) {
      const unit = panel.isPercent ? '%' : '';

      attrLines.push(`${panel.name}（${panel.affixTypeName}）：${panel.washBonus}${unit} / ${panel.washCap}${unit}`);
      attrActions.push([]);
    }
  } else {
    attrLines.push('暂无已显现词条');
    attrActions.push([]);
  }
  sections.push({ lines: attrLines, lineActions: attrActions });

  if (artifact.recoveryEffects?.length) {
    sections.push({ lines: ['资源恢复固有效果', ...artifact.recoveryEffects.flatMap(effect => [recoveryEffectText(effect), effect.conditionText])] });
  }
  const otherActions = [...actions.filter(action => action !== upgrade && action !== wash), { label: '储物袋', command: '/储物袋 本命' }];

  sections[sections.length - 1].actions = otherActions;

  return sections;
}
