export function stageLabels(stages: number[]): string {
  const ranges: string[] = [];
  let start = 0;
  let end = 0;

  for (const stage of stages) {
    if (start && stage !== end + 1) {
      ranges.push(start === end ? `${start}` : `${start}～${end}`);
      start = 0;
    }
    if (!start) {
      start = stage;
    }
    end = stage;
  }
  if (start) {
    ranges.push(start === end ? `${start}` : `${start}～${end}`);
  }

  return ranges.join('、');
}
