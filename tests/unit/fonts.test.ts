import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: plain ESM script, no types
import { KEEP } from '../../scripts/font-ranges.mjs';

const ROOT = join(__dirname, '../..');
const ARABIC_SCRIPT = /[؀-ۿݐ-ݿࡰ-ࣿﭐ-﷿ﹰ-﻿]/u;

function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files(p, out);
    else if (/\.(tsx?|json|html|css)$/.test(name)) out.push(p);
  }
  return out;
}

const kept = (cp: number) => (KEEP as [number, number][]).some(([a, b]) => cp >= a && cp <= b);

describe('the trimmed card font (scripts/subset-fonts.mjs)', () => {
  it('keeps every Arabic character the words and the interface use', () => {
    const missing = new Map<string, string>();
    for (const file of [...files(join(ROOT, 'src')), ...files(join(ROOT, 'shared')), join(ROOT, 'index.html')]) {
      for (const ch of readFileSync(file, 'utf8')) {
        if (ARABIC_SCRIPT.test(ch) && !kept(ch.codePointAt(0)!)) missing.set(ch, file.slice(ROOT.length + 1));
      }
    }
    // If this fails: widen KEEP in scripts/font-ranges.mjs, run `npm run fonts:subset`, commit the fonts.
    expect([...missing].map(([ch, file]) => `U+${ch.codePointAt(0)!.toString(16).toUpperCase()} in ${file}`)).toEqual([]);
  });

  it('is in the repo, and about half the size of the full files', () => {
    for (const weight of [400, 600]) {
      const name = `noto-naskh-arabic-arabic-${weight}-normal.woff2`;
      const cut = join(ROOT, 'src/assets/fonts', name);
      expect(existsSync(cut), name).toBe(true);
      const full = statSync(join(ROOT, 'node_modules/@fontsource/noto-naskh-arabic/files', name)).size;
      expect(statSync(cut).size).toBeLessThan(full * 0.6);
    }
  });
});
