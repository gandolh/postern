import type { Id } from "../types/core.js";

export function normalizeLabelName(name: string): string {
  return name
    .toLowerCase()
    .split("/")
    .map((part) => part.replace(/[\s_-]+/g, " ").trim())
    .join("/");
}

export function createLabelResolver(labels: readonly { id: Id; path: string }[]): (name: string) => Id | undefined {
  const byPath = new Map<string, Id>();
  const byLeaf = new Map<string, Id[]>();
  for (const { id, path } of labels) {
    const key = normalizeLabelName(path);
    if (!byPath.has(key)) byPath.set(key, id);
    const leaf = key.slice(key.lastIndexOf("/") + 1);
    byLeaf.set(leaf, [...(byLeaf.get(leaf) ?? []), id]);
  }
  return (name) => {
    const key = normalizeLabelName(name);
    if (key === "") return undefined;
    const exact = byPath.get(key);
    if (exact !== undefined) return exact;
    const leaves = byLeaf.get(key);
    return leaves && leaves.length === 1 ? leaves[0] : undefined;
  };
}
