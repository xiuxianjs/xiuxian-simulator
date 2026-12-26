import type { DataEnums } from 'alemonjs';

// Mark only locally constructed navigation rows. A business action may use
// the very same command, so neither its text nor its label identifies it.
const navigation = new WeakSet<object>();

export function markPublicNavigation(node: object): void {
  navigation.add(node);
}

export function isPublicNavigation(node: object): boolean {
  return navigation.has(node);
}

export function hasPublicNavigation(nodes: DataEnums[]): boolean {
  return nodes.some(node => isPublicNavigation(node) || (node.type === 'BT.group' && node.value.some(isPublicNavigation)));
}
