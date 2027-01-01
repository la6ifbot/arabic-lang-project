import { expect, test } from 'vitest';
import { arDays, arPearls, countOn, daysLeft, dayOf, dueBy, learnedIn, oneChange, reached, streak, waiting, type PMap } from '../../src/journey/logic';

const now = new Date(2027, 0, 10, 15, 0);
const at = (day: number, h = 12) => new Date(2027, 0, day, h).toISOString();
const p = (slug: string, seen = 10, due = 13, box: 1 | 2 | 3 = 2) =>
  ({ [slug]: { slug, box, lastReviewedAt: at(seen), dueAt: at(due), timesSeen: 1, lapses: 0 } }) as PMap;
const many = (n: number, seen = 1, due = 20): PMap => Object.assign({}, ...Array.from({ length: n }, (_, i) => p(`w${i}`, seen, due)));
const slugs = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`);

test('a learned word is a pearl for good; “still learning” isn’t one yet', () => {
  const map = { ...p('a', 1, 2), ...p('b', 10, 11, 1), ...p('retired') };
  expect(learnedIn(map, ['a', 'b', 'c'])).toBe(1);
  expect(countOn(map, dayOf(now))).toBe(1);
});

test('days in a row: an empty today keeps it, an empty yesterday ends it', () => {
  const days = (...d: number[]) => new Set(d.map((x) => dayOf(new Date(2027, 0, x))));
  expect(streak(days(8, 9, 10), now)).toBe(3);
  expect(streak(days(8, 9), now)).toBe(2);
  expect(streak(days(7, 8), now)).toBe(0);
  expect(streak(new Set(), now)).toBe(0);
  // Over the new year and the spring clock change.
  expect(streak(new Set(['2026-12-31', '2027-01-01']), new Date(2027, 0, 1, 0, 5))).toBe(2);
  expect(streak(new Set(['2027-03-27', '2027-03-28', '2027-03-29']), new Date(2027, 2, 29, 0, 30))).toBe(3);
});

test('words that are due, and the days left', () => {
  const map = { ...p('a', 1, 9), ...p('b', 1, 11), ...p('c', 1, 9, 1) };
  expect(dueBy(map, ['a', 'b', 'c'], now.getTime())).toBe(1);
  expect(daysLeft(495, 5)).toBe(99);
  expect(daysLeft(1, 10)).toBe(1);
});

test('milestones, the greatest first', () => {
  const all = slugs(60);
  const seas = [{ id: 'sky', slugs: slugs(50) }, { id: 'none', slugs: [] }];
  expect(reached(many(9), all, seas)).toEqual([]);
  expect(reached(many(10), all, seas).map((m) => m.id)).toEqual(['n:10']);
  expect(reached(many(50), all, seas).map((m) => m.id)).toEqual(['sea:sky', 'n:50', 'n:10']);
  expect(reached(many(60), all, seas)[0].id).toBe('all');
});

test('one word changed is a swipe; several are not', () => {
  const a = p('a');
  expect(oneChange({}, a)).toBe('a');
  expect(oneChange(a, {})).toBe('a');
  expect(oneChange(a, { ...a })).toBeNull();
  expect(oneChange({}, { ...a, ...p('b') })).toBeNull();
});

test('a reminder promises only what is there', () => {
  const all = slugs(100);
  const today = new Date(2027, 0, 10, 20);
  const later = new Date(2027, 0, 12, 8);
  expect(waiting({}, all, 5, today, now)).toEqual({ kind: 'new', n: 5 });
  expect(waiting(many(2, 10), all, 5, today, now)).toEqual({ kind: 'new', n: 3 });
  expect(waiting(many(5, 10), all, 5, today, now)).toBeNull();
  expect(waiting(many(5, 10), all, 5, later, now)).toEqual({ kind: 'new', n: 5 });
  expect(waiting(many(4, 1, 11), all, 5, later, now)).toEqual({ kind: 'back', n: 4 });
  expect(waiting(many(98, 1, 20), all, 5, later, now)).toEqual({ kind: 'new', n: 2 });
  expect(waiting(many(100, 1, 20), all, 5, later, now)).toBeNull();
});

test('Arabic counts', () => {
  expect([1, 2, 3, 10, 11, 99, 100, 103, 165].map(arDays)).toEqual(['يوم واحد', 'يومان', '3 أيام', '10 أيام', '11 يومًا', '99 يومًا', '100 يوم', '103 أيام', '165 يومًا']);
  expect(arPearls(5)).toBe('5 لآلئ');
});
