// 只有列表生成的只读详情指令携带来源页。旧消息仍按首页处理，页码不参与业务请求。
export function originSuffix(page: number): string {
  return Number.isSafeInteger(page) && page > 1 ? ` p${page}` : '';
}

export function detailOrigin(text = '') {
  const match = /\s+p([1-9]\d*)\s*$/u.exec(text);
  const page = Number(match?.[1]);

  return {
    input: match ? text.slice(0, match.index) : text,
    suffix: originSuffix(page),
    back: (command: string) => (originSuffix(page) ? `${command} ${page}` : command)
  };
}
