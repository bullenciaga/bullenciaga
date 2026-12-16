import { platformSignupsAdmin } from './platform-signups-admin.mjs';
import { platformSignup } from './platform-signup.mjs';
import { merchPreview } from './merch-preview.mjs';
import { createGoodsRuntime } from './goods-runtime.mjs';
import { rareFourPreviewRead } from './rare-four-preview.mjs';
import { campaignsGateway } from './campaigns-gateway.mjs';

// Keep short-domain visits on the established origin for wallets and sessions.
const aliases = new Set(['bullen.app', 'www.bullen.app']);
const websiteHosts = new Set(['bullenciaga.com', 'www.bullenciaga.com']);
const hsts = 'max-age=31536000';

// Keep the native iPhone Chrome scroll view at the viewport's extent. Its
// fullscreen controller otherwise reacts to document content-size/offset
// changes during navigation. The page scrolls in body; the header and dialogs
// remain viewport-fixed. No transform, font override, or page-script swapping.
const iphoneNavigation = `<style data-bullen-navigation>
@media (max-width: 820px) {
  html[data-bullen-page] {
    --bullen-scroll-surface: body;
    height: 100%;
    min-height: 0;
    overflow: hidden;
  }
  html[data-bullen-page] body {
    box-sizing: border-box;
    height: 100%;
    min-height: 0 !important;
    overflow-y: auto;
    overscroll-behavior-y: contain;
    scroll-behavior: inherit;
  }
  html[data-bullen-page] body.bullen-mobile-buy-open {
    overflow: hidden;
  }
  .bullen-site-shell {
    background: #050505 !important;
    -webkit-backdrop-filter: none !important;
    backdrop-filter: none !important;
  }
}
</style>
<script data-bullen-scroll-state>
(function () {
  var enabled = function () { return matchMedia('(max-width: 820px)').matches; };
  var saved = history.state && history.state.__bullenScroll;
  var ready = false, departing = false, restoring = false, pending, lastWrite = -Infinity;
  var save = function () {
    clearTimeout(pending);
    if (!ready || departing || !enabled() || restoring || !document.body) return;
    var state = history.state;
    if (state !== null && (typeof state !== 'object' || Array.isArray(state))) return;
    saved = {x: document.body.scrollLeft, y: document.body.scrollTop};
    lastWrite = performance.now();
    try {
      history.replaceState(Object.assign({}, state, {__bullenScroll: saved}), '');
    } catch (_) {}
  };
  var restore = function () {
    if (!enabled() || !saved || !document.body || !Number.isFinite(saved.y)) return;
    clearTimeout(pending);
    restoring = true;
    document.body.scrollTo({left: Number.isFinite(saved.x) ? saved.x : 0, top: saved.y, behavior: 'instant'});
    requestAnimationFrame(function () { restoring = false; });
  };
  // Checkpoints belong to this history entry, contain only scroll coordinates,
  // and preserve unrelated state. Rate-limit writes during kinetic scrolling.
  var checkpoint = function (event) {
    if (event.target !== document.body || restoring || !enabled()) return;
    if (performance.now() - lastWrite >= 500) save();
    else {
      clearTimeout(pending);
      pending = setTimeout(save, 500 - (performance.now() - lastWrite));
    }
  };
  document.addEventListener('scroll', checkpoint, true);
  document.addEventListener('scrollend', checkpoint, true);
  document.addEventListener('click', function (event) {
    if (event.target.closest && event.target.closest('a[href]')) save();
  }, true);
  // On WebKit, history.state can already refer to the destination at pagehide.
  // Never write to history during document teardown.
  addEventListener('pagehide', function () { clearTimeout(pending); departing = true; });
  addEventListener('pageshow', function (event) {
    if (event.persisted) { departing = false; ready = true; restore(); }
  });
  addEventListener('popstate', function () {
    if (!ready || departing) return;
    clearTimeout(pending);
    saved = history.state && history.state.__bullenScroll;
    restoring = true;
    requestAnimationFrame(function () { restoring = false; restore(); });
  });
  window.__BULLEN_RESTORE_SCROLL = function () { ready = true; restore(); };
})();
</script>`;

const website = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // Retired links never forward wallet addresses, invite codes or tracking parameters.
    if (/^\/(?:thedrop|unlock)(?:\.html)?(?:\/|$)/i.test(url.pathname) ||
        /^\/(?:thedrop-buy\.js|wallet-passport\.js|ledger-preview\.json|house-ledger\.js|house-intelligence\.css)$/i.test(url.pathname)) {
      return new Response(null, {status:410,headers:{'X-Robots-Tag':'noindex','Cache-Control':'public, max-age=3600'}});
    }
    const retired = /^\/(curve|ledger|passport|proof)(?:\.html)?\/?$/i.exec(url.pathname);
    if (retired) {
      const replacement = {curve:'/lock',proof:'/lock',ledger:'/patchnotes',passport:'/objects'}[retired[1].toLowerCase()];
      return new Response(null,{status:301,headers:{Location:new URL(replacement,url.origin).href,'Referrer-Policy':'no-referrer'}});
    }
    if (['/deepdive.js', '/deepdive.css', '/deepdive-snapshot.json', '/holding-study.json',
         '/what-if-i-held.js', '/what-if-i-held.css', '/holding-math.js'].includes(url.pathname)) {
      return new Response(null, {status:410, headers:{'X-Robots-Tag':'noindex', 'Cache-Control':'public, max-age=3600'}});
    }
    if (/^\/(?:deepdive|what-if-i-held)(?:\.html)?\/?$/.test(url.pathname)) {
      if (!['GET','HEAD'].includes(request.method)) return new Response('Method not allowed',{status:405,headers:{Allow:'GET, HEAD'}});
      return new Response(request.method==='HEAD'?null:'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Analytics retired — BULLENCIAGA</title><style>body{margin:0;min-height:100vh;display:grid;place-content:center;gap:1rem;padding:2rem;box-sizing:border-box;background:#050505;color:#f5f3ee;font:18px system-ui}h1{font-size:clamp(2rem,5vw,4rem);letter-spacing:-.05em;margin:0}p{max-width:36rem;line-height:1.6;color:#aaa}a{color:inherit;text-underline-offset:5px}</style><main><h1>This analytics page has retired.</h1><p>The one-time study is complete. Explore current market and supply information in Stats.</p><a href="/stats">View Stats ↗</a></main></html>',{status:410,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'public, max-age=3600','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",'X-Robots-Tag':'noindex'}});
    }
    const campaignResponse = await campaignsGateway(request, env);
    if (campaignResponse) return campaignResponse;
    const rareFourRead = rareFourPreviewRead(request, env);
    if (rareFourRead) return rareFourRead;
    if (['/goods', '/merch'].some(path => url.pathname === path || url.pathname.startsWith(`${path}/`))) return merchPreview(request, env, ctx);
    if (url.pathname === '/platform/signups') return platformSignupsAdmin(request, env);
    if (url.pathname === '/platform/signup') return platformSignup(request, env);
    // The named product now opens its app. Keep legacy form/admin APIs local.
    if (['/access', '/access/', '/access.html', '/platform', '/platform/', '/platform.html'].includes(url.pathname)) {
      if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', {status:405,headers:{Allow:'GET, HEAD'}});
      // A fixed destination prevents open redirects and forwarding contact/query data.
      return Response.redirect('https://ondisplay.app/', 308);
    }
    const userAgent = request.headers.get('User-Agent') || '';
    const iphoneChrome = /\biPhone\b/i.test(userAgent) && /\bCriOS\//i.test(userAgent);
    const documentPath = !url.pathname.split('/').pop().includes('.') || /\.html$/i.test(url.pathname);
    let assetRequest = request;
    if (iphoneChrome && documentPath && ['GET', 'HEAD'].includes(request.method)) {
      // An old cached cover document must not survive a 304 after this fix.
      const headers = new Headers(request.headers);
      headers.delete('If-None-Match');
      headers.delete('If-Modified-Since');
      assetRequest = new Request(request, { headers });
    }
    // Preserve asset routing, including _redirects and private-page _headers.
    const asset = await env.ASSETS.fetch(assetRequest);
    if (asset.status !== 200 || !/^text\/html\b/i.test(asset.headers.get('Content-Type') || '')) return asset;
    const response = new Response(asset.body, asset);
    const vary = response.headers.get('Vary');
    if (!vary?.split(',').some(value => ['*', 'user-agent'].includes(value.trim().toLowerCase()))) {
      response.headers.set('Vary', [vary, 'User-Agent'].filter(Boolean).join(', '));
    }
    if (!iphoneChrome) return response;

    // Chrome iOS reports viewport-fit=cover to its native container at window
    // load, after our initial header and content can already be painted:
    // chromium/src/ios/web/js_features/fullscreen/resources/fullscreen.ts.
    // Send auto in the first HTML bytes; never toggle the viewport in page JS.
    // Safari, Brave, Android and desktop keep the original document and fade.
    response.headers.set('Cache-Control', 'private, no-store');
    response.headers.delete('ETag');
    response.headers.delete('Last-Modified');
    response.headers.delete('Content-Length');
    return new HTMLRewriter().on('style[data-bullen-boot]', {
      element(element) { element.before(iphoneNavigation, { html: true }); },
    }).on('meta[name="viewport"]', {
      element(element) {
        const content = element.getAttribute('content');
        if (content) element.setAttribute('content', content.replace(/viewport-fit\s*=\s*cover/gi, 'viewport-fit=auto'));
      },
    }).transform(response);
  },
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const alias = aliases.has(url.hostname);
    const websiteHost = websiteHosts.has(url.hostname);
    // Upgrade before asset redirects, login forms or API handlers can run.
    // Keep www on its own HTTPS origin so existing sessions remain valid.
    if (alias || (websiteHost && url.protocol === 'http:')) {
      return new Response(null, {
        status: 308,
        headers: {
          Location: `https://${alias ? 'bullenciaga.com' : url.hostname}${url.pathname}${url.search}`,
          'Cache-Control': 'public, max-age=300',
          ...(url.protocol === 'https:' ? { 'Strict-Transport-Security': hsts } : {}),
        },
      });
    }
    const response = await website.fetch(request, env, ctx);
    if (!websiteHost || url.protocol !== 'https:') return response;
    // Cover successful pages, redirects, static assets and protected responses.
    // Subdomains are separate services; do not opt them into HSTS here.
    const secure = new Response(response.body, response);
    secure.headers.set('Strict-Transport-Security', hsts);
    return secure;
  },
  async queue(batch, env) {
    const runtime=createGoodsRuntime(env);
    if (!runtime) { for (const message of batch.messages) message.retry({delaySeconds:60}); return; }
    await runtime.queue(batch);
  },
  async scheduled(event, env, ctx) {
    const runtime=createGoodsRuntime(env);
    if (runtime) { const task=runtime.scheduled(); if (ctx?.waitUntil) ctx.waitUntil(task); else await task; }
  },
};
