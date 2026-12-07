// Waits until Apple has processed an uploaded build and it is ready for the testers in TestFlight
// (.github/workflows/ios-testflight.yml, after scripts/ios-testflight.sh). Asks the App Store Connect
// API with the same key (ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY from the repository's secrets), every 30
// seconds for up to 40 minutes. Prints only states, never the key.
//   node scripts/ios-testflight-status.mjs 2612071547
import { createPrivateKey, sign } from 'node:crypto';
import { appendFileSync } from 'node:fs';

const { ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY, GITHUB_STEP_SUMMARY } = process.env;
const BUNDLE_ID = 'space.durar.app';
const build = process.argv[2];
if (!ASC_KEY_ID || !ASC_ISSUER_ID || !ASC_KEY || !build) {
  console.error('usage: ASC_KEY_ID=… ASC_ISSUER_ID=… ASC_KEY=… node scripts/ios-testflight-status.mjs <build>');
  process.exit(2);
}

// App Store Connect wants a token signed with the key (ES256), valid for at most 20 minutes.
const key = createPrivateKey(ASC_KEY);
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
function token() {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64({ alg: 'ES256', kid: ASC_KEY_ID, typ: 'JWT' })}.${b64({
    iss: ASC_ISSUER_ID, iat: now, exp: now + 600, aud: 'appstoreconnect-v1',
  })}`;
  const signature = sign('sha256', Buffer.from(unsigned), { key, dsaEncoding: 'ieee-p1363' });
  return `${unsigned}.${signature.toString('base64url')}`;
}
async function api(path) {
  const res = await fetch(`https://api.appstoreconnect.apple.com${path}`, {
    headers: { Authorization: `Bearer ${token()}` },
  });
  if (!res.ok) throw new Error(`${path.split('?')[0]}: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

const time = () => new Date().toISOString().slice(11, 19);
const summary = (lines) => GITHUB_STEP_SUMMARY && appendFileSync(GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);

// What the states mean, for the run's summary page.
const READY = {
  IN_BETA_TESTING: 'ready: the internal testers can install it in TestFlight',
  READY_FOR_BETA_TESTING: 'processed, but not given to a tester group yet (App Store Connect → TestFlight)',
};
const STUCK = {
  MISSING_EXPORT_COMPLIANCE: 'Apple wants the encryption question answered in App Store Connect → TestFlight',
  PROCESSING_EXCEPTION: 'Apple could not process it; see the email from App Store Connect',
  EXPIRED: 'expired',
};

const apps = await api(`/v1/apps?filter[bundleId]=${BUNDLE_ID}&fields[apps]=name`);
const app = apps.data[0];
if (!app) throw new Error(`no app with bundle ID ${BUNDLE_ID} in App Store Connect`);
console.log(`${time()} ${app.attributes.name}, build ${build}`);

let last = '';
let outcome = null;
for (const deadline = Date.now() + 40 * 60_000; Date.now() < deadline; ) {
  const res = await api(
    `/v1/builds?filter[app]=${app.id}&filter[version]=${build}&include=buildBetaDetail` +
      '&fields[builds]=version,processingState,buildBetaDetail&fields[buildBetaDetails]=internalBuildState',
  );
  const found = res.data[0];
  const processing = found?.attributes.processingState ?? 'not listed yet';
  const detail = (res.included ?? []).find((item) => item.type === 'buildBetaDetails');
  const internal = detail?.attributes.internalBuildState ?? '-';
  const now = `processing ${processing}, internal testing ${internal}`;
  if (now !== last) console.log(`${time()} ${now}`);
  last = now;
  if (processing === 'FAILED' || processing === 'INVALID') {
    outcome = { ok: false, text: `Apple rejected the build (${processing}); see the email from App Store Connect` };
  } else if (READY[internal]) {
    outcome = { ok: true, text: READY[internal] };
  } else if (STUCK[internal]) {
    outcome = { ok: false, text: STUCK[internal] };
  }
  if (outcome) break;
  await new Promise((resolve) => setTimeout(resolve, 30_000));
}
outcome ??= { ok: false, text: 'still not ready after 40 minutes; look in App Store Connect → TestFlight' };

console.log(`${time()} ${outcome.text}`);
summary(['## In TestFlight', '', `Build ${build}: ${outcome.text}.`]);
process.exit(outcome.ok ? 0 : 1);
