import type { Speech } from '../shared/audio';
export function speechJobs(words: unknown[]): (Speech & { slug: string; what: string })[];
export function sentenceWordJobs(words: unknown[]): (Speech & { slug: string; what: string })[];
export function timesJobs(words: unknown[]): (Speech & { slug: string; what: string })[];
export function learnJobs(learn: Record<string, { ex: number; ar: string }[]>): (Speech & { slug: string; what: string })[];
export function cost(chars: number, engine?: 'neural' | 'standard'): number;
export function spotCheck(words: unknown[]): { slug: string; ar: string; translit: string; why: string[] }[];
