// Local-only visual/integration fixture. Never included in the Worker bundle.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {harness,campaign,publish} from './fixture.mjs';
const port=Number(process.env.CAMPAIGN_TEST_PORT||8839),base=`http://127.0.0.1:${port}`,h=harness();
await publish(h,campaign({slug:'a-little-house-favour',title:'A little House favour.',description:'A piece from the House. A few ways to make it yours.\n\nChoose your actions, collect your entries, and leave the rest to the draw.',prizes:[{name:'A piece of House Goods',description:'Choose a piece from the first collection. Local test campaign only.',quantity:1}]}));
if(process.env.CAMPAIGN_TEST_EMAIL==='1'){
  // Opt-in local fixture only: no requests or messages reach a real provider.
  const auth='https://abcdefghijklmnopqrst.supabase.co',fakeUsers=new Map();
  Object.assign(h.env,{CAMPAIGNS_AUTH_URL:auth,CAMPAIGNS_AUTH_PUBLISHABLE_KEY:'sb_publishable_fixture_only'});
  globalThis.fetch=async(url,options)=>{
    if(!String(url).startsWith(auth+'/auth/v1/'))throw new Error('Network is disabled in the email fixture.');
    if(String(url).endsWith('/otp')){
      if(JSON.parse(options.body).email==='linked@example.test')return Response.json({code:422,error_code:'user_already_exists',msg:'User already registered'},{status:422});
      return Response.json({});
    }
    if(String(url).endsWith('/verify')){const input=JSON.parse(options.body);if(!fakeUsers.has(input.email))fakeUsers.set(input.email,crypto.randomUUID());return input.token==='11112222'?Response.json({access_token:'fixture-only',user:{id:fakeUsers.get(input.email),email:input.email,email_confirmed_at:'2026-01-01T00:00:00Z'}}):Response.json({error:'invalid code'},{status:401});}
    if(String(url).endsWith('/logout?scope=local'))return new Response(null,{status:204});
    throw new Error('Unexpected email fixture request.');
  };
}
if(process.env.CAMPAIGN_TEST_AUTOMATIC==='1'){
  if(process.env.CAMPAIGN_TEST_EMAIL!=='1')throw new Error('Automatic fixture needs the mocked email provider.');
  Object.assign(h.env,{CAMPAIGNS_INSTAGRAM_ACCESS_TOKEN:'fixture-only',CAMPAIGNS_INSTAGRAM_ACCOUNT_ID:'987654321'});
  const emailFetch=globalThis.fetch;
  globalThis.fetch=async(url,options)=>{
    if(!String(url).startsWith('https://graph.facebook.com/'))return emailFetch(url,options);
    if(!new URL(url).pathname.endsWith('/comments'))return Response.json({id:'123456789',owner:{id:'987654321'},permalink:'https://www.instagram.com/p/FixturePost/'});
    const record=h.ledger.store.one("SELECT doc FROM challenges WHERE kind='instagram-comment' ORDER BY expires_at DESC LIMIT 1"),d=record?JSON.parse(record.doc):null;
    return Response.json({data:d?[{id:'44445555',text:'A fixture comment '+d.code,from:{id:'22223333',username:d.username},timestamp:new Date(d.createdAt+100).toISOString(),hidden:false}]:[]});
  };
  await publish(h,campaign({slug:'automatic-fixture',title:'Automatic entries fixture',actions:[
    {id:'answer',type:'question',mode:'answer',label:'The House password',points:4,frequency:'once',target:'',answers:['the house']},
    {id:'account',type:'ondisplay',mode:'account',label:'Verify on display.',points:5,frequency:'once'},
    {id:'mail',type:'newsletter',mode:'confirmation',label:'Letters from the House',points:5,frequency:'once',target:'',consentText:'Send me House news by email. I can unsubscribe at any time.'},
    {id:'ig',type:'instagram_comment',mode:'api',label:'A comment with character',points:3,frequency:'once',target:'https://www.instagram.com/p/FixturePost/',targetId:'123456789'}
  ]}));
}
if(process.env.CAMPAIGN_TEST_SOCIAL==='1'){
  Object.assign(h.env,{CAMPAIGNS_DISCORD_CLIENT_ID:'test-client',CAMPAIGNS_DISCORD_CLIENT_SECRET:'fixture'});
  if(process.env.CAMPAIGN_TEST_HERD==='1')Object.assign(h.env,{CAMPAIGNS_AUTH_URL:'https://abcdefghijklmnopqrst.supabase.co',CAMPAIGNS_AUTH_PUBLISHABLE_KEY:'sb_publishable_test_key'});
  // All provider actions in this fixture are local. Never send messages or publish posts.
  Object.assign(h.env,{CAMPAIGNS_X_CLIENT_ID:'fixture-client',CAMPAIGNS_X_CLIENT_SECRET:'fixture-secret',CAMPAIGNS_X_BEARER:'fixture-bearer'});
  const auth=h.env.CONTROL_AUTH.fetch;
  h.env.CONTROL_AUTH.fetch=async req=>{
    if(!req.url.endsWith('/campaigns/telegram'))return auth(req);
    const data=await req.json();
    const status={ok:true,bot:'bullenciagabot',group:'bullenciaga'};
    if(data.op==='start')return Response.json({...status,ticket:'gp_'+'a'.repeat(24)+'_'+'b'.repeat(24)});
    if(data.op==='verify')return Response.json({...status,verified:data.code==='345.'+'f'.repeat(24),subject:'345'});
    return Response.json(status);
  };
  const previousFetch=globalThis.fetch;
  globalThis.fetch=async (url,options)=>{
    if(process.env.CAMPAIGN_TEST_EMAIL==='1'&&String(url).startsWith('https://abcdefghijklmnopqrst.supabase.co/auth/v1/'))return previousFetch(url,options);
    if(String(url)==='https://api.x.com/2/oauth2/token')return Response.json({access_token:'fixture-only'});
    if(String(url)==='https://api.x.com/2/users/me')return Response.json({data:{id:'333',username:'test'}});
    const post=(id,type)=>({id,text:'I would take the ghost bull #bullenciaga',author_id:'333',created_at:new Date().toISOString(),referenced_tweets:[{id:'987654321',type}]});
    if(String(url).startsWith('https://api.x.com/2/tweets/search/recent?')){
      const q=new URL(url).searchParams.get('query');
      return Response.json({data:q==='from:test quotes_of_tweet_id:987654321 -is:retweet'?[post('10444','quoted')]:[]});
    }
    if(String(url).startsWith('https://api.x.com/2/tweets/10445?'))return Response.json({data:post('10445','replied_to')});
    if(String(url)==='https://api.x.com/2/users/by/username/bullenciagahq')return Response.json({data:{id:'2118971614633037824',username:'bullenciagahq'}});
    if(String(url).startsWith('https://api.x.com/2/tweets/987654321?'))return Response.json({data:{id:'987654321',author_id:'2118971614633037824',created_at:new Date(Date.now()-120000).toISOString()}});
    throw Error('Remote access disabled.');
  };
  await publish(h,campaign({slug:'social-test',title:'Social fixture',actions:[
    {type:'x_follow',id:'hq',mode:'api',label:'Follow HQ',points:5,target:'https://x.com/bullenciagahq'},
    {type:'telegram',id:'tg',mode:'bot',label:'Join Telegram',points:3}
  ]}));
}
h.env.CAMPAIGNS_ORIGIN=base;
const root=path.resolve(import.meta.dirname,'../../site');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.mjs':'text/javascript','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const server=http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,base);
    if(url.pathname.startsWith('/campaigns/api/')){
      const chunks=[];for await(const chunk of req)chunks.push(chunk);const bytes=Buffer.concat(chunks);
      const response=await h.ledger.fetch(new Request(url,{method:req.method,headers:req.headers,body:bytes.length?bytes:undefined}));
      res.statusCode=response.status;for(const [k,v] of response.headers)if(k!=='set-cookie')res.setHeader(k,v);const cookies=response.headers.getSetCookie();if(cookies.length)res.setHeader('Set-Cookie',cookies);res.end(Buffer.from(await response.arrayBuffer()));return;
    }
    const filePath=/^\/campaigns(?:\/[a-z0-9-]+)?\/?$/.test(url.pathname)?'/campaigns/index.html':decodeURIComponent(url.pathname);
    const file=path.resolve(root,'.'+filePath);if(!file.startsWith(root+'/')){res.writeHead(403);res.end();return;}
    const data=await fs.readFile(file);res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(data);
  }catch{res.writeHead(404);res.end('Not found');}
});
server.listen(port,'127.0.0.1',()=>console.log(`Local campaign fixture: ${base}/campaigns`));
