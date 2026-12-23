const ratePattern = /^「[^」]+」：(基础修为|修为) \+[0-9]+(?:\.[0-9]+)?%$/;
const legacyPattern = /^(月卡|金手指|VIP修为|天赋基础修为|天赋修为|天赋|师门赐福|赐福|回归增益|回归|道侣同队|锦鲤赐福)\+[0-9]+$/;

function notes(text?: string): string[] {
  return (text ?? '').replace(/[（）()]/g, '').split(/\s*[·，、]\s*/).map(note => note.trim());
}

export function settledExperienceEffectLines(text?: string): string[] {
  return [...new Set(notes(text).filter(note => ratePattern.test(note)))];
}

export function isExperienceEffectNote(text: string): boolean {
  return notes(text).some(note => ratePattern.test(note) || legacyPattern.test(note)) || text.startsWith('锦鲤赐福：');
}
