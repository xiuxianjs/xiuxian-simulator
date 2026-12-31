import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import ts from 'typescript';
import { Format, onResponse, ResultCode, shutdownLogger } from 'alemonjs';
import { useMessage } from '../../src/utils/useMessage';
import { createTestApp } from '../helpers/media-app';
import { createMarkdownText } from '../../node_modules/@alemonjs/qq-bot/lib/format.js';
import { markdownButtonLabel } from '../../src/utils/buttonLabel';
import { createQuoteMarkdown, FormatGui } from '../../src/utils/messageHelper';
import { filterFeatureFormat } from '../../src/utils/featureVisibility';
import { manualCommandLinks } from '../../src/utils/manualCommandLinks';

after(() => shutdownLogger());

test('所有源码 Markdown 按钮必须经统一标题函数，原生键盘单独识别', () => {
  const configPath = resolve('tsconfig.json');
  const config = ts.readConfigFile(configPath, ts.sys.readFile);
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, resolve('.'));
  const program = ts.createProgram(parsed.fileNames, parsed.options);
  const checker = program.getTypeChecker();
  let markdownCount = 0;
  let keyboardCount = 0;
  const missing: string[] = [];
  for (const source of program.getSourceFiles()) {
    if (source.isDeclarationFile || !resolve(source.fileName).startsWith(resolve('src') + sep)) continue;
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'addButton') {
        const type = checker.typeToString(checker.getTypeAtLocation(node.expression.expression));
        const location = `${source.fileName}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
        if (type === 'FormatMarkDown') {
          markdownCount++;
          const title = node.arguments[0];
          if (!title || !ts.isCallExpression(title) || title.expression.getText(source) !== 'markdownButtonLabel') missing.push(location);
        } else if (type === 'FormatButtonGroup') {
          keyboardCount++;
        } else {
          missing.push(`${location}: 未审计的按钮类型 ${type}`);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  const sites = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter(file => /\.tsx?$/.test(file))
    .reduce((count, file) => count + (readFileSync(resolve('src', file), 'utf8').match(/\.addButton\s*\(/g)?.length ?? 0), 0);
  assert.equal(markdownCount + keyboardCount, sites, '源码按钮调用必须全部经过类型检查');
  assert.ok(markdownCount > 0);
  assert.ok(keyboardCount > 0);
  assert.deepEqual(missing, []);
});

test('服务端旧标题、无装饰标题和已转换标题在真实发送中保持统一，指令不变', async t => {
  const app = createTestApp();
  t.after(() => app.dispose());
  const labels = ['同意', '[同意]', '‹同意›', '[[同意]]', ' ‹[同意]› '];
  for (const label of labels) {
    const handler = onResponse(['private.message.create'], async () => {
      const [message] = useMessage();
      await message.send(FormatGui({
        isPrivate: true,
        header: [{ label, command: '/宗门审核' }],
        content: Format.createMarkdown().addBlockquote(createQuoteMarkdown(['申请者'], [{ label, command: '/宗门审核同意 1001829', autoEnter: true }])),
        footer: [{ label, command: '/我的灵田' }]
      }));
    });
    const result = await app.runHandler(handler, app.events.privateMessage({ platform: 'qq-bot' }));
    assert.deepEqual(result.errors, []);
    assert.equal(result.messages.length, 1);
    const message = result.messages[0];
    assert.equal(result.actions[message.actionIndex].results?.[0].code, ResultCode.Ok);
    for (const command of ['/宗门审核', '/宗门审核同意 1001829', '/我的灵田']) assert.ok(message.commands.includes(command));
    const encoded = message.nodes.flatMap(node => node.type === 'Markdown' ? [createMarkdownText(node.value)] : []).join('\n');
    const rendered = encoded.replace(/(text|show)="([^"]*)"/g, (_, key, value) => `${key}="${decodeURIComponent(value)}"`);
    assert.ok(encoded.includes(`text="${encodeURIComponent('/宗门审核同意 1001829')}" show="${encodeURIComponent('‹同意›')}"`));
    assert.equal((rendered.match(/show="‹同意›"/g) ?? []).length, 3);
    assert.ok(rendered.includes('<qqbot-cmd-input text="/宗门审核同意 1001829" show="‹同意›" />'));
    assert.doesNotMatch(rendered, /<qqbot-cmd-enter\b/);
    assert.doesNotMatch(rendered, /show="[^\"]*[\[\]]/);
  }
  assert.equal(markdownButtonLabel('材料[稀有]'), '‹材料‹稀有››');
});

test('功能过滤移除重置命令时保留加粗特权说明', () => {
  const row = Format.createMarkdown().addBold('每周可重置周礼包1次').addButton(markdownButtonLabel('重置本周'), { data: '/充值 周礼包 重置', autoEnter: false });
  const original = Format.create().addMarkdown(Format.createMarkdown().addBlockquote(row));
  const sent = manualCommandLinks(filterFeatureFormat(original, () => false));
  const markdown = sent.value.find(node => node.type === 'Markdown');

  assert.ok(markdown);
  assert.equal(createMarkdownText(markdown.value, 'c2c').trim(), '> **每周可重置周礼包1次**');
});
