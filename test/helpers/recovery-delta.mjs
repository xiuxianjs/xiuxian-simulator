import assert from 'node:assert/strict';

// Validate the intended advice addition before comparing every unchanged node
// against a frozen legacy bubble. Unknown or missing additions must fail.
export function withoutExpectedAdvice(messages, expectations) {
  const copy = structuredClone(messages);
  let found = 0;
  for (const nodes of copy) for (const node of nodes) {
    if (node.type !== 'Markdown') continue;
    // Advice is rendered as contiguous quote rows with no tutorial heading.
    if (!expectations.length) continue;
    const index = node.value.findIndex(child => child.type === 'MD.blockquote' &&
      child.value.some(part => part.type === 'MD.text' && part.value.includes(expectations[0].text)));
    if (index < 0) continue;
    found++;
    for (const [offset, expected] of expectations.entries()) {
      const position = index + offset * 2;
      assert.equal(node.value[position - 1].type, 'MD.newline');
      const quote = node.value[position];
      assert.equal(quote.type, 'MD.blockquote');
      assert.ok(quote.value.some(part => part.type === 'MD.text' && part.value.includes(expected.text)), expected.text);
      assert.deepEqual(quote.value.filter(child => child.type === 'MD.button').map(child => child.options.data), [expected.command]);
    }
    node.value.splice(index - 1, expectations.length * 2);
  }
  assert.equal(found, expectations.length ? 1 : 0, 'expected advice count');
  return copy;
}

export function replaceExpectedText(messages, from, to) {
  const copy = structuredClone(messages);
  const visit = value => {
    if (!value || typeof value !== 'object') return;
    if (value.type === 'MD.text' && value.value === from) value.value = to;
    else for (const child of Object.values(value)) {
      if (Array.isArray(child)) child.forEach(visit);
      else visit(child);
    }
  };
  visit(copy);
  return copy;
}
