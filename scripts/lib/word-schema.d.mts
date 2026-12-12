export const ARABIC: RegExp;
export const HARAKAT: RegExp;
export const TRANSLIT: RegExp;
export const FIRST_ADDED: string;
export const BORROWED_TOPIC: string;
export const TOPIC_TARGET: number;
export interface Report {
  errors: string[];
  warnings: string[];
}
export function validateTopics(topics: unknown): Report;
export function validateWords(words: unknown, topics?: { id: string }[]): Report;
/** `ar`: the text the voice reads when say has no `ar` of its own (for say.ipaWords). */
export function sayError(say: unknown, ar?: string): string | null;
