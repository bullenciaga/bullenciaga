import assert from 'node:assert/strict';

const baseUrl = new URL(process.env.SMOKE_BASE_URL ?? 'https://bullenciaga.com');
assert.equal(baseUrl.protocol, 'https:', 'smoke target must use HTTPS');
assert.equal(baseUrl.pathname, '/', 'smoke target must be an origin URL');
assert.equal(baseUrl.search, '', 'smoke target must not include a query');
assert.equal(baseUrl.hash, '', 'smoke target must not include a fragment');

const includeApi = process.env.SMOKE_INCLUDE_API !== '0';
const smokePhase = process.env.SMOKE_PHASE ?? 'post-release';
assert(['preflight', 'post-release'].includes(smokePhase), 'SMOKE_PHASE must be preflight or post-release');
const maxAttempts = Number(process.env.SMOKE_MAX_ATTEMPTS ?? 8);
const initialRetryDelayMs = Number(process.env.SMOKE_RETRY_DELAY_MS ?? 2_000);
assert(Number.isInteger(maxAttempts) && maxAttempts >= 1 && maxAttempts <= 20, 'SMOKE_MAX_ATTEMPTS must be an integer from 1 to 20');
assert(Number.isFinite(initialRetryDelayMs) && initialRetryDelayMs >= 0 && initialRetryDelayMs <= 30_000, 'SMOKE_RETRY_DELAY_MS must be from 0 to 30000');

const retryableStatuses = new Set([404, 408, 425, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524]);
const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const pageChecks = [
  ['/world', /<title>BULLENCIAGA — World<\/title>/i],
  ['/what-if-i-held', /<title>Analytics retired — BULLENCIAGA/i, 410],
  ['/dev', /<title>BULLENCIAGA — The Developer Record/i],
  ['/buy', /<title>BULLENCIAGA — Buy \$BULLEN/i],
  ['/', smokePhase === 'preflight'
    ? /<title>BULLENCIAGA — (?:A token with horns\.|One House\. Everything connected\.)/i
    : /<title>BULLENCIAGA — One House\. Everything connected\.<\/title>/i],
  ['/deepdive', /<title>Analytics retired — BULLENCIAGA/i, 410],
  ['/stats', /<title>BULLENCIAGA — Live Dashboard/i],
  ['/chart', /<title>BULLENCIAGA — \$BULLEN chart/i],
  ['/curve', /<title>BULLENCIAGA — the curve/i],
  ['/transparency', /<title>BULLENCIAGA — moderation record/i],
  ['/refer', /<title>BULLENCIAGA — Referrals/i],
  ['/referrals', /<title>BULLENCIAGA — Weekly Payouts/i],
  ['/thedrop', /<title>BULLENCIAGA — The Drop/i],
  ['/giveaways', /<title>BULLENCIAGA — Giveaways/i],
  ['/tape', /<title>THE TAPE — Live \$BULLEN Market/i],
  ['/patchnotes', /<title>BULLENCIAGA — House Record/i],
  ['/patchnotes-006', /<title>BULLENCIAGA — House Record · Edition 006 Archive/i],
  ['/patchnotes-005', /<title>BULLENCIAGA — House Record · Edition 005 Archive/i],
  ['/patchnotes-004', /<title>BULLENCIAGA — House Record · Edition 004 Archive/i],
  ['/patchnotes-003', /<title>BULLENCIAGA — House Record · Edition 003 Archive/i],
  ['/patchnotes-002', /<title>BULLENCIAGA — House Record · Edition 002 Archive/i],
  ['/patchnotes-001', /<title>BULLENCIAGA — House Record · Edition 001 Archive/i],
  ['/lock', /<title>BULLENCIAGA — Burn Reserve/i],
  ['/ledger', /<title>BULLENCIAGA — Living Ledger/i],
  ['/passport', /<title>BULLENCIAGA — Wallet Passport/i],
  ...(smokePhase === 'post-release' ? [['/tfr', /<title>The Fitting Room · BULLENCIAGA<\/title>/]] : []),
  ...(smokePhase === 'post-release' ? [['/multiplier', /<title>The BULLEN multiplier · BULLENCIAGA<\/title>/i]] : []),
  ['/flywheel', /<title>The House in motion · BULLENCIAGA<\/title>/i],
];
const retiredPaths = new Set(['/curve','/ledger','/passport','/thedrop']);
const effectivePageChecks = smokePhase === 'preflight'
  // Preflight proves the currently deployed release. Pages introduced by the
  // candidate cannot exist until after promotion, so require them only in the
  // post-release smoke test.
  ? pageChecks.filter(([path]) => !retiredPaths.has(path) && !['/world', '/what-if-i-held', '/deepdive', '/dev', '/access', '/buy', '/giveaways', '/tape', '/patchnotes', '/patchnotes-001', '/patchnotes-002', '/lock', '/ledger', '/passport', '/flywheel'].includes(path))
  : pageChecks.filter(([path])=>!retiredPaths.has(path));

const apiChecks = [
  ['/supply', (body) => Number.isFinite(Number(body.circulatingSupply)) && typeof body.workerVersion === 'string'],
  ['/ohlcv?tf=1h', (body) => body.ok === true && Array.isArray(body.candles)],
  ['/supply/history', (body) => body.ok === true && Number(body.count) > 0 && Array.isArray(body.events)],
  ['/supply/proof', (body) => body.ok === true && Array.isArray(body.burns) && 'burnedActual' in body && 'unaccounted' in body],
  ['/volume/tape', (body) => body.ok === true && Array.isArray(body.trades) && typeof body.summary === 'object'],
  ['/volume/ledger', (body) => body.ok === true && Array.isArray(body.events) && typeof body.updatedAt === 'string'],
];

async function fetchChecked(path, validateResponse, expectedStatus = null) {
  const url = new URL(path, baseUrl);
  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    url.searchParams.set('smoke', `${Date.now()}-${Math.random().toString(16).slice(2)}`);
    let shouldRetry = true;
    try {
      const response = await fetch(url, {
        redirect: 'manual',
        headers: { 'user-agent': 'bullenciaga-release-smoke/1' },
        signal: AbortSignal.timeout(45_000),
      });
      if (expectedStatus === null ? response.status >= 200 && response.status < 300 : response.status === expectedStatus) {
        // A newly promoted asset version may briefly return the previous HTML
        // with HTTP 200. Require the expected content inside the same bounded
        // retry loop; persistent stale/wrong content must still fail the release.
        if (validateResponse) await validateResponse(response.clone(), url);
        return { response, url };
      }

      lastError = new Error(`${url} returned HTTP ${response.status}`);
      // A removed static redirect can briefly outlive the promoted asset version.
      // Retry only the known former /buy destination; never follow it or accept
      // it as success. A persistent redirect still fails and rolls back.
      const priorBuyRedirect = path === '/buy' && response.status === 302 &&
        (response.headers.get('location') || '').startsWith('https://pump.fun/coin/BULLENxRbvuwjo4DLBKBbh23cNQ4ZbpDeQKuoVXL7exN');
      const previousDashboard = expectedStatus === 410 && response.status === 200;
      // A stale alias is never followed or accepted as a retired endpoint.
      const priorUnlock = path === '/unlock' && response.status === 302 &&
        new URL(response.headers.get('location') || '', url).pathname === '/thedrop';
      shouldRetry = retryableStatuses.has(response.status) || priorBuyRedirect || priorUnlock || previousDashboard;
    } catch (error) {
      lastError = error;
    }

    if (!shouldRetry || attempt === maxAttempts) throw lastError;
    const delayMs = Math.min(initialRetryDelayMs * (2 ** (attempt - 1)), 10_000);
    console.warn(`smoke attempt ${attempt}/${maxAttempts} failed for ${url.pathname}: ${lastError.message}; retrying in ${delayMs}ms`);
    await sleep(delayMs);
  }

  throw lastError;
}

async function fetchRedirectChecked(path, expectedStatus = 301) {
  const url = new URL(path, baseUrl);
  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    url.searchParams.set('smoke', `${Date.now()}-${Math.random().toString(16).slice(2)}`);
    try {
      const response = await fetch(url, {
        redirect: 'manual',
        headers: { 'user-agent': 'bullenciaga-release-smoke/1' },
        signal: AbortSignal.timeout(45_000),
      });
      if (response.status === expectedStatus) {
        const previousProof = ['/proof','/proof.html'].includes(path) &&
          new URL(response.headers.get('location') || '', url).pathname === '/curve';
        if (previousProof) throw Error('Previous burn destination still served');
        return { response, url };
      }
      lastError = new Error(`${url} returned HTTP ${response.status} instead of ${expectedStatus}`);
    } catch (error) {
      lastError = error;
    }

    if (attempt === maxAttempts) throw lastError;
    const delayMs = Math.min(initialRetryDelayMs * (2 ** (attempt - 1)), 10_000);
    console.warn(`redirect smoke attempt ${attempt}/${maxAttempts} failed for ${url.pathname}: ${lastError.message}; retrying in ${delayMs}ms`);
    await sleep(delayMs);
  }

  throw lastError;
}

for (const [path, marker, expectedStatus] of effectivePageChecks) {
  if (smokePhase !== 'post-release' && path === '/patchnotes-006') continue;
  const { url } = await fetchChecked(path, async (response, url) => {
    assert.match(response.headers.get('content-type') ?? '', /text\/html/i, `${url} did not return HTML`);
    const body = await response.text();
    assert(marker.test(body), `${url.pathname} is missing its expected build marker`);
    if (smokePhase === 'post-release' && path === '/patchnotes') {
      assert(body.includes('Public edition 007') && body.includes('href="/patchnotes-006"')
        && body.includes('worn and heard.'), 'House Record edition 007 has not reached this edge');
    }
    if (path === '/patchnotes-006') {
      assert(body.includes('Public edition 006') && body.includes('record-archive-notice') && body.includes('href="/patchnotes"'), 'Edition 006 archive has not reached this edge');
    }
    if (path === '/patchnotes-005') {
      assert(body.includes('Public edition 005') && body.includes('record-archive-notice') && body.includes('href="/patchnotes"'), 'Edition 005 archive has not reached this edge');
    }
    if (path === '/patchnotes-004') {
      assert(body.includes('Public edition 004') && body.includes('record-archive-notice') && body.includes('href="/patchnotes"'), 'Edition 004 archive has not reached this edge');
    }
    if (path === '/patchnotes-003') {
      assert(body.includes('Public edition 003') && body.includes('record-archive-notice') && body.includes('href="/patchnotes"'), 'Edition 003 archive has not reached this edge');
    }
    if (path === '/patchnotes-002') {
      assert(body.includes('Public edition 002') && body.includes('record-archive-notice') && body.includes('href="/patchnotes"'), 'Edition 002 archive has not reached this edge');
    }
    if (path === '/patchnotes-001') {
      assert(body.includes('Public edition 001') && body.includes('48 hours inside the House.')
        && body.includes('href="/patchnotes"'), 'House Record archive has not reached this edge');
    }
  }, expectedStatus);
  console.log(`page smoke: ok ${url.pathname}`);
}

if (smokePhase === 'post-release') {
  for (const [path, markers] of [
    ['/house-record.css', ['.record-archive-card', '.record-editions']],
    ['/bullen-ui.css', ['width: 112px;', 'padding: 10px 14px;', 'font-size: 11px;']],
  ]) {
    await fetchChecked(path, async response => {
      assert.match(response.headers.get('content-type') ?? '', /text\/css/i);
      const css = await response.text();
      assert(markers.every(marker => css.includes(marker)), `${path} release styles have not reached this edge`);
    });
    console.log(`asset smoke: ok ${path}`);
  }
  for (const path of ['/access', '/access/', '/access.html', '/platform', '/platform/', '/platform.html']) {
    const {response} = await fetchRedirectChecked(path, 308);
    assert.equal(response.headers.get('location'),'https://ondisplay.app/','Legacy preview must open only the canonical app');
    console.log(`redirect smoke: ok ${path} -> ON DISPLAY.`);
  }
  for(const path of ['/thedrop','/unlock']) await fetchChecked(path,async response=>{assert.equal(response.headers.get('x-robots-tag'),'noindex')},410);
  for (const [path, destination] of [['/proof','/lock'],['/proof.html','/lock'],['/curve','/lock'],['/passport','/objects'],['/ledger','/patchnotes']]) {
    const { response, url } = await fetchRedirectChecked(path);
    const location = response.headers.get('location');
    assert(location, `${url} redirect omitted its Location header`);
    const target = new URL(location, url);
    assert.equal(target.origin, baseUrl.origin, `${url} redirects away from the canonical website`);
    assert.equal(target.pathname, destination, `${url} does not redirect to ${destination}`);
    console.log(`redirect smoke: ok ${url.pathname} -> ${target.pathname}`);
  }
}

if (includeApi) {
  for (const [path, contract] of apiChecks) {
    const { response, url } = await fetchChecked(path);
    assert.match(response.headers.get('content-type') ?? '', /application\/json/i, `${url} did not return JSON`);
    const body = await response.json();
    assert(contract(body), `${url} failed its response contract: ${JSON.stringify(body).slice(0, 500)}`);
    console.log(`api smoke: ok ${url.pathname}`);
  }
}
