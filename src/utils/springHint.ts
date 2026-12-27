// Consume at most once, inside the originating message's normal bubble.
const hints = new WeakMap<object, string>();

export function setSpringHint(event: object, value: string) {
  hints.set(event, value);
}

export function takeSpringHint(event?: object | null) {
  if (!event) { return; }
  const hint = hints.get(event);

  hints.delete(event);

  return hint;
}
