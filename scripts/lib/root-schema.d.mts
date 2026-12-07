export const ROOTS_COMPLETE: boolean;
export const RELATIVES_MIN: number;
export const RELATIVES_MAX: number;
export const ROOT_PAGE_MIN: number;
export interface RootReport {
  errors: string[];
  warnings: string[];
  stats: { registry?: number; roots?: number; pages?: number; thin?: string[]; pendingWords?: number; pendingRoots?: number };
}
export function rootFormatError(root: unknown): string | null;
export function validateRoots(registry: unknown, words: { slug: string; ar: string; root?: string; rootNote?: string; rootAt?: unknown }[], opts?: { complete?: boolean }): RootReport;
