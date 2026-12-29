import { messages, type MessageKey } from "@/lib/i18n";

// The same text in both languages, for places that can't hold two <span>s (select options).
export type Both = { ar: string; en: string };
export type Option = Both & { value: string };

export function both(k: MessageKey, vars: Record<string, string> = {}): Both {
  const fill = (s: string) => s.replace(/\{(\w+)\}/g, (_, v: string) => vars[v] ?? "");
  return { ar: fill(messages.ar[k]), en: fill(messages.en[k]) };
}
export const plain = (s: string): Both => ({ ar: s, en: s });

type B = { buildingNumber: string | null; district: string | null };
export const buildingText = (b: B) => both("dashboard.buildingLine", { number: b.buildingNumber ?? "", district: b.district ?? "" });
export const unitText = (u: { unitNumber: string; unitType: string | null }) => both("dashboard.unitLine", { type: u.unitType ?? "", number: u.unitNumber });

export const optionsOf = (prefix: string, values: readonly string[]): Option[] => values.map((value) => ({ value, ...both(`${prefix}.${value}` as MessageKey) }));
export const buildingOptions = (list: (B & { id: string })[]): Option[] => list.map((b) => ({ value: b.id, ...buildingText(b) }));
export const people = (list: { id: string; name: string }[]): Option[] => list.map((m) => ({ value: m.id, ...plain(m.name) }));
