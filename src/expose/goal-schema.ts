import { object, text, boolean, list } from './schema';

export const taskList = list(object({ id: text, label: text, detail: text, met: boolean, needs: list(text), watch: list(text), next: text }));
