// Fixed public campaign creative. Never fetch private draft data for crawlers.
const herdURL='https://bullenciaga.com/campaigns/herd';
const herdCard='https://bullenciaga.com/assets/giveaways/guest-pass/take-a-bull-home-v1.jpg';
const cardTitle='Take a Bull Home | BULLENCIAGA';
const cardDescription='Three HERD NFTs, three winners. Meet #349, #759 and #445 and choose how to enter the free BULLENCIAGA giveaway.';
const cardAlt='HERD #349 in a black cap, #759 with white horns and #445 in a black hoodie. Take a Bull Home. Three HERD NFTs, three winners.';
const cardHead=`<title>${cardTitle}</title>
<link rel="canonical" href="${herdURL}">
<meta name="description" content="${cardDescription}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="BULLENCIAGA">
<meta property="og:url" content="${herdURL}">
<meta property="og:title" content="${cardTitle}">
<meta property="og:description" content="${cardDescription}">
<meta property="og:image" content="${herdCard}">
<meta property="og:image:secure_url" content="${herdCard}">
<meta property="og:image:width" content="1600">
<meta property="og:image:height" content="800">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:alt" content="${cardAlt}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="@bullenciagahq">
<meta name="twitter:title" content="${cardTitle}">
<meta name="twitter:description" content="${cardDescription}">
<meta name="twitter:image" content="${herdCard}">
<meta name="twitter:image:alt" content="${cardAlt}">`;

const pageHeaders={
  'Cache-Control':'private, no-store',
  'X-Robots-Tag':'noindex, nofollow, noarchive',
  'Referrer-Policy':'no-referrer',
  'X-Content-Type-Options':'nosniff',
  'X-Frame-Options':'DENY',
  'Permissions-Policy':'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' https:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};
export async function campaignsGateway(request,env){
  const url=new URL(request.url);
  if(url.pathname!=='/campaigns'&&!url.pathname.startsWith('/campaigns/'))return null;
  if(url.hostname==='www.bullenciaga.com')return Response.redirect(`https://bullenciaga.com${url.pathname}${url.search}`,308);
  if(url.pathname==='/campaigns/api'||url.pathname.startsWith('/campaigns/api/')){
    if(!env.CAMPAIGNS_API)return new Response(JSON.stringify({error:'UNAVAILABLE',message:'Campaigns are being connected. Please try again shortly.'}),{status:503,headers:{...pageHeaders,'Content-Type':'application/json'}});
    return env.CAMPAIGNS_API.fetch(request);
  }
  if(!/^\/campaigns(?:\/[a-z0-9-]+)?\/?$/.test(url.pathname))return null;
  if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405,headers:{...pageHeaders,Allow:'GET, HEAD'}});
  if(/^\/campaigns\/the-guest-pass\/?$/.test(url.pathname))return Response.redirect(herdURL+url.search,302);
  const featured=/^\/campaigns\/herd\/?$/.test(url.pathname);
  const assetURL=new URL('/campaigns/',url);
  const asset=await env.ASSETS.fetch(new Request(assetURL,{method:request.method}));
  const response=new Response(asset.body,asset);
  for(const [k,v] of Object.entries(pageHeaders))response.headers.set(k,v);
  if(!featured||!asset.ok)return response;
  for(const name of ['Content-Length','Content-Encoding','ETag','Last-Modified'])response.headers.delete(name);
  if(request.method==='HEAD')return new Response(null,response);
  const html=(await response.text()).replace(/<meta name="description"[^>]*>\s*<title>[^<]*<\/title>/,cardHead);
  return new Response(html,response);
}
