export const DAYS: number;
export function widgetWords(
  words: { slug: string; ar: string; translit: string; meanings: string[]; examples: { ar: string; en: string }[]; added?: string }[],
  start?: string,
  days?: number,
): { start: string; days: number[]; words: [string, string, string, string, string, string][] };
