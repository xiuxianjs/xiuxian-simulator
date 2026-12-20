import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bubbleSemantics } from './bubble-semantics.mjs';

// Render both handlers against the same Go receipt. Keep the legacy assertion
// for unchanged messages. For migrated panels pin the visible facts, mentions,
// attachment count and command targets, including manual-entry commands.
function presentation(value, receiptFields) {
  const view = Array.isArray(value) ? bubbleSemantics(value) : value;
  const buttons = [];
  function collect(node) {
    if (Array.isArray(node)) return node.forEach(collect);
    if (node?.type === 'MD.button' || node?.type === 'Button') {
      if (node.options?.autoEnter === false) buttons.push(node.options.data);
    } else if (Array.isArray(node?.value)) collect(node.value);
  }
  collect(value);
  // Substitute only the exact value from this run's receipt. A stale or
  // incorrectly formatted timestamp must still fail the panel comparison.
  let text = view.text;
  for (const [key, field] of Object.entries(receiptFields)) {
    if (field) text = text.replaceAll(field, `<${key}>`);
  }
  return JSON.stringify([text, view.commands, view.mentions, view.images?.length, buttons.sort()])
    .replace(/(?:\d{4}-)?\d\d-\d\d \d\d:\d\d(?::\d\d)?/g, '<日期时间>')
    .replace(/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/gi, '<凭证>')
    .replace(/r1_[a-z0-9_]{24,}/g, '<续页凭证>');
}

export function comparePanel(name, current, previous, reason, receiptFields = {}) {
  const before = presentation(previous, receiptFields);
  const after = presentation(current, receiptFields);
  const changes = JSON.parse(readFileSync(new URL(`../fixtures/panels/${name}.json`, import.meta.url), 'utf8'));
  const keys = ['text', 'commands', 'mentions', 'images', 'manual'];
  const legacy = JSON.parse(before);
  const context = Object.fromEntries(keys.map((key, i) => [key, legacy[i]]));
  context.case = reason ?? null;
  const expected = legacy.map((value, i) => {
    const rules = changes[keys[i]] ?? [];
    const match = rules.find(([from, , when]) =>
      JSON.stringify(from) === JSON.stringify(value) &&
      (!when || when.some(condition => Object.entries(condition).every(([key, expectedValue]) =>
        JSON.stringify(context[key]) === JSON.stringify(expectedValue)))));
    return match ? match[1] : value;
  });
  assert.deepEqual(JSON.parse(after), expected, reason);
}
