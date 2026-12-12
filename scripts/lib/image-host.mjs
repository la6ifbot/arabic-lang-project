// img.durar.space helpers shared by scripts/cards.mjs and scripts/illustrations.mjs.
// Reads go through the public CloudFront host (the CI key can only PutObject); writes go to S3.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { IMAGE_BUCKET, IMAGE_ORIGIN, IMAGE_REGION } from '../../shared/cards.ts';

/**
 * The keys already seen on the host, served with CORS (one per line), when HOST_SEEN names a file: CI
 * keeps it between runs (actions/cache in .github/workflows/ci.yml). Every key is a content hash, written
 * once and never changed, so a key seen once is there for good and isn't asked about again. Without it
 * each run asked CloudFront about every file twice, about 5,000 requests a run, half the free plan's
 * month by 12 Dec 2026 (the owner, Amazon's email). Keys seen without CORS are asked about again each time.
 */
const SEEN_FILE = process.env.HOST_SEEN;
const seen = new Set(SEEN_FILE && existsSync(SEEN_FILE) ? readFileSync(SEEN_FILE, 'utf8').split('\n').filter(Boolean) : []);
function rememberSeen(keys) {
  if (!SEEN_FILE || !keys.length) return;
  for (const k of keys) seen.add(k);
  mkdirSync(dirname(SEEN_FILE), { recursive: true });
  writeFileSync(SEEN_FILE, [...seen].sort().join('\n') + '\n');
}

/** Sent with every HEAD, so the answer shows whether CloudFront adds the CORS header the site needs. */
const SITE_ORIGIN_HEADER = { Origin: 'https://durar.space' };
export const IMMUTABLE = 'public, max-age=31536000, immutable';
/** CloudFront keeps a 403/404 for about 10 s, so a file uploaded a moment ago can still look missing. */
const NEGATIVE_CACHE_MS = 15_000;

/** Runs `fn` over `items`, `n` at a time. */
export async function pool(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

/**
 * HEADs each key on the public host. Returns { missing, noCors } (lists of keys).
 * 403/404 = missing (CloudFront answers 403 for absent objects in a private bucket); other errors throw.
 */
export async function headOnHost(keys) {
  const known = keys.filter((k) => seen.has(k));
  const ask = keys.filter((k) => !seen.has(k));
  if (known.length) console.log(`(${known.length} of ${keys.length} already seen on the host in an earlier run: not asked again)`);
  const res = await pool(ask, 16, async (key) => {
    const url = `${IMAGE_ORIGIN}/${key}`;
    const r = await fetch(url, { method: 'HEAD', headers: SITE_ORIGIN_HEADER }).catch((e) => {
      throw new Error(`can't reach ${url} (${e.cause?.code ?? e.message}). Is img.durar.space set up?`);
    });
    if (r.status === 403 || r.status === 404) return { key, missing: true };
    if (!r.ok) throw new Error(`${url} answered ${r.status}`);
    return { key, missing: false, cors: r.headers.get('access-control-allow-origin') !== null };
  });
  rememberSeen(res.filter((r) => !r.missing && r.cors).map((r) => r.key));
  return {
    missing: res.filter((r) => r.missing).map((r) => r.key),
    noCors: res.filter((r) => !r.missing && !r.cors).map((r) => r.key),
  };
}

/** Like headOnHost, but asks again about missing keys once CloudFront's negative cache has expired. */
export async function checkOnHost(keys, { wait = NEGATIVE_CACHE_MS } = {}) {
  const first = await headOnHost(keys);
  if (!first.missing.length) return first;
  await new Promise((r) => setTimeout(r, wait));
  const again = await headOnHost(first.missing);
  return { missing: again.missing, noCors: [...first.noCors, ...again.noCors] };
}

/** An S3 client for the image bucket, from the upload-only key in GitHub's repository secrets. */
export async function s3() {
  const accessKeyId = process.env.IMAGES_AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.IMAGES_AWS_SECRET_ACCESS_KEY;
  if (!accessKeyId || !secretAccessKey)
    throw new Error('IMAGES_AWS_ACCESS_KEY_ID and IMAGES_AWS_SECRET_ACCESS_KEY must be set (GitHub repository secrets).');
  const { S3Client, PutObjectCommand } = await import('@aws-sdk/client-s3');
  const client = new S3Client({ region: IMAGE_REGION, credentials: { accessKeyId, secretAccessKey } });
  return { send: (input) => client.send(new PutObjectCommand({ Bucket: IMAGE_BUCKET, ...input })) };
}

/** Write-once upload: S3 refuses to overwrite (If-None-Match: *). Returns 'uploaded' or 'exists'. */
export async function putOnce(client, Key, Body, ContentType) {
  try {
    await client.send({ Key, Body, ContentType, CacheControl: IMMUTABLE, IfNoneMatch: '*' });
    return 'uploaded';
  } catch (e) {
    const status = e?.$metadata?.httpStatusCode;
    if (status === 412 || status === 409) return 'exists';
    throw e;
  }
}
