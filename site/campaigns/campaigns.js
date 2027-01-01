export const $=(s,root=document)=>root.querySelector(s);
export const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const fmt=value=>new Intl.NumberFormat('en').format(value||0);
export const date=(value,tz='Europe/Warsaw')=>new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:tz}).format(new Date(value));
export function toast(message,error=false){const t=$('#toast');t.textContent=message;t.classList.toggle('error',error);t.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.hidden=true,9000);}
export async function api(path,{method='GET',data,key}={}){
  const headers={Accept:'application/json'};if(data!==undefined)headers['Content-Type']='application/json';if(key)headers.Authorization=`Bearer ${key}`;
  let res;try{res=await fetch('/campaigns/api'+path,{method,headers,body:data===undefined?undefined:JSON.stringify(data),credentials:'same-origin',cache:'no-store'});}catch{throw new Error('The connection was interrupted. Please try again.');}
  let value;try{value=await res.json();}catch{throw new Error('The service is temporarily unavailable. Please try again.');}
  if(!res.ok){const error=new Error(value.message||'The request could not be completed.');error.code=value.error;throw error;}return value;
}
export function badge(status){return `<span class="badge ${esc(status)}">${esc(status)}</span>`;}
export function download(name,value,mime='application/json') {const link=document.createElement('a');link.download=name;const url=URL.createObjectURL(new Blob([typeof value==='string'?value:JSON.stringify(value,null,2)],{type:mime}));link.href=url;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export async function busy(button,work){if(button.disabled)return;button.disabled=true;const original=[...button.childNodes];button.textContent='Working…';try{return await work();}catch(e){toast(e.message,true);}finally{if(button.isConnected){button.disabled=false;button.replaceChildren(...original);}}}
export const icons={free:'✦',visit:'↗',x_follow:'𝕏',x_like:'𝕏',x_repost:'𝕏',x_reply:'𝕏',x_quote:'𝕏',discord_join:'D',instagram_follow:'◎',instagram_like:'◎',instagram_comment:'◎',instagram_share:'◎',question:'?',creative:'✧',custom:'+',tiktok:'♪',youtube:'▶',telegram:'↗',facebook:'f',newsletter:'@'};
let config,me={authenticated:false},campaign,progress,demo=false;
const commentChallenges=new Map();
const app=$('#app');
export const sample={id:'sample',slug:'a-little-house-favour',title:'A little House favour.',description:'A piece from the House. A few ways to make it yours.\n\nChoose your actions, collect your entries, and leave the rest to the draw.',cover:'/assets/house-record/007-seated-1280.webp',status:'draft',revision:1,startsAt:'2026-10-25T12:00:00Z',endsAt:'2026-11-08T22:59:00Z',timeZone:'Europe/Warsaw',prizes:[{name:'Your next House prize',description:'Set the exact prize, quantity and delivery details in the studio.',quantity:1}],actions:[{id:'free',type:'free',mode:'automatic',label:'Put your name in the room',instructions:'A free entry to get you started.',points:1,frequency:'once',target:''},{id:'x-follow',type:'x_follow',mode:'review',label:'Keep up with the House on X',instructions:'Follow @bullenciagahq. Submit your handle and a link to evidence so the organizer can review it.',target:'https://x.com/bullenciagahq',targetId:'',points:5,frequency:'once'},{id:'ig',type:'instagram_follow',mode:'review',label:'Find Lily off the runway',instructions:'Follow @lilyenciaga. Submit your Instagram handle and a proof link for review.',target:'https://www.instagram.com/lilyenciaga/',targetId:'',points:5,frequency:'once'},{id:'goods',type:'visit',mode:'visit',label:'A look around the wardrobe',instructions:'Explore House Goods. This records an outbound visit, not a purchase or social interaction.',target:'https://bullenciaga.com/goods',targetId:'',points:2,frequency:'once'}],referral:{enabled:true,points:5,cap:20},rules:'This is an interactive example, not an active giveaway. No entries or prizes are available here. Set your campaign rules before publishing.',eligibility:'Set the age, countries and any other eligibility requirements in the studio.',privacy:'Campaign identity, action evidence and entry records are used to verify participation and administer the draw. Configure your retention period and contact details before publishing.',stats:{entrants:0,points:0,pending:0}};

function accountLabel(){const b=$('#account-button');b.textContent=me.authenticated?'Your account':'Sign in';}
function statusFor(c){if(c.window)return c.status==='live'&&c.window.phase==='upcoming'?'upcoming':c.status;if(c.status==='live'&&Date.parse(c.startsAt)>Date.now())return 'upcoming';if(c.status==='live'&&Date.parse(c.endsAt)<=Date.now())return 'ended';return c.status;}
const guestPrizes = [
  {name:'HERD #349',description:'Grey bull · Lacquer horns · Black cap',color:'Seafoam Teal'},
  {name:'HERD #759',description:'Ghost bull · White horns · Double Brown branding',color:'Black'},
  {name:'HERD #445',description:'Magenta bull · White horns · Black hoodie',color:'Butter Yellow'}
];
function prizeArt(prize){
  const piece=guestPrizes.find(x=>x.name===prize.name);
  return piece && {...piece,src:'/assets/giveaways/guest-pass/herd-'+piece.name.slice(6)+'.webp'};
}
export function prizeStrip(prizes,compact=false){
  const pieces=prizes.map(prizeArt);
  if(!pieces.length||pieces.some(x=>!x))return '';
  return `<div class="herd-prizes${compact?' compact':''}">${pieces.map(piece=>{
    const img=`<img src="${piece.src}" alt="${piece.name}, ${piece.description}, ${piece.color} background" width="1024" height="1024">`;
    return compact?img:`<button type="button" class="prize-card" data-piece="${piece.name}" aria-label="View ${piece.name}" aria-haspopup="dialog">${img}<span>${piece.name}<svg width="15" height="15" viewBox="0 0 16 16" stroke="currentColor" fill="none" stroke-width="1.5" aria-hidden="true"><path d="M2 7V2h5m2 0h5v5M2 9v5h5m2 0h5V9"/></svg></span></button>`;
  }).join('')}</div>`;
}
function showPiece(button){
  const names=[...button.closest('.herd-prizes').querySelectorAll('[data-piece]')].map(b=>b.dataset.piece);
  const items=names.map(name=>prizeArt({name}));
  let at=names.indexOf(button.dataset.piece);
  if(at<0||items.some(x=>!x))return;
  const dialog=document.createElement('dialog');
  dialog.className='prize-inspector';
  dialog.setAttribute('aria-label','View prizes');
  dialog.innerHTML=`<div class="prize-bar"><span></span><button type="button" class="quiet" aria-label="Close prize viewer" autofocus>×</button></div><img width="1024" height="1024" alt=""><div class="prize-info" aria-live="polite"><h2></h2><p></p></div><div class="prize-nav"><button type="button" class="button light" data-dir="-1">← Previous</button><button type="button" class="button light" data-dir="1">Next →</button></div>`;
  const paint=()=>{
    const x=items[at],img=$('img',dialog);
    img.alt=x.name+' on '+x.color;img.src=x.src;
    $('h2',dialog).textContent=x.name;
    $('p',dialog).textContent=x.description;
    $('.prize-bar span',dialog).textContent=`Prize ${at+1} of ${items.length}`;
    $('.prize-nav',dialog).hidden=items.length<2;
  };
  function move(delta){at=(at+items.length+delta)%items.length;paint();}
  dialog.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();move(e.key==='ArrowRight'?1:-1);}});
  dialog.querySelectorAll('[data-dir]').forEach(b=>b.onclick=()=>move(Number(b.dataset.dir)));
  $('.prize-bar button',dialog).onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{dialog.remove();button.focus({preventScroll:true});},{once:true});
  document.body.append(dialog);paint();dialog.showModal();
}
document.addEventListener('click',e=>{const b=e.target.closest('button[data-piece]');if(b)showPiece(b);});

function tile(c){return `<a class="campaign-tile" href="/campaigns/${esc(c.slug)}">${prizeStrip(c.prizes,true)||`<img loading="lazy" src="${esc(c.cover)}" alt="${esc(c.title)} campaign artwork">`}<div class="tile-copy">${badge(statusFor(c))}<h3>${esc(c.title)}</h3><p>${esc(c.prizes.map(p=>p.name).join(' · '))}</p><p>${hasHousePicks(c)?'House Picks ↗':esc(closeLabel(c))}</p></div></a>`;}
const passActions=[
  ['x_like','Like the giveaway post',2,'api','Like the original post on X, then connect X to check your like. Likes are private and need the account that liked the post.'],
  ['x_repost','Repost the giveaway',3,'api','Repost the original on X. Return here to check it once.'],
  ['x_quote','Quote it with your pick',5,'api','Pick a bull and edit the suggested line. Quote the original on X, then return to verify.'],
  ['x_reply','Leave a reply on X',1,'api','What would you name your bull? Reply directly to the launch post in your own words and include #bullenciaga.'],
  ['x_follow','Follow @bullenciagahq',5,'api','Already following? Connect X and check your existing follow.'],
  ['ondisplay','Create an on display. account',5,'account','Confirm your email with a one-time code. Existing on display. accounts count too.'],
  ['telegram','Join Telegram',3,'bot','Already in the group? Get your private campaign code from BULLENBOT. New members can join first.'],
  ['discord_join','Join Discord',3,'api','Already in the server? Connect Discord to check membership. New members should finish the welcome steps first.'],
  ['youtube','Visit BULLENCIAGA on YouTube',2,'visit','Visit @bullenciagafilms and subscribe if you like the films. The channel visit counts either way.'],
  ['visit','Visit the House',1,'visit','Explore bullenciaga.com and return here to claim your point.'],
].map(([type,label,points,mode,instructions])=>({type,label,points,mode,instructions,id:type,frequency:'once'}));

// The same platform marks as the House footer, Telegram's own mark and the on display. framing icon.
const brands={
  x:`<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="currentColor"><path d="M18.9 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.65h2.039L6.486 3.24H4.298Z"/></svg>`,
  discord_join:`<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="currentColor"><path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.211.375-.445.865-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .078-.01c3.927 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .079.01c.12.099.246.198.373.292a.077.077 0 0 1-.006.127 12.3 12.3 0 0 1-1.873.891.076.076 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03ZM8.02 15.33c-1.182 0-2.157-1.085-2.157-2.419 0-1.334.956-2.419 2.157-2.419 1.21 0 2.176 1.095 2.157 2.419 0 1.334-.956 2.419-2.157 2.419Zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.334.955-2.419 2.157-2.419 1.21 0 2.176 1.095 2.157 2.419 0 1.334-.946 2.419-2.157 2.419Z"/></svg>`,
  youtube:`<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="currentColor"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.071 0 12 0 12s0 3.929.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.872.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.929 24 12 24 12s0-3.929-.502-5.814ZM9.545 15.568V8.432L15.818 12l-6.273 3.568Z"/></svg>`,
  ondisplay:`<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 72"><g fill="none" stroke="currentColor" stroke-width="5"><path d="M18 11H9v50h9M54 11h9v50h-9"/><path d="M29 22h14v28H29z"/></g></svg>`,
  telegram:`<img src="/assets/giveaways/guest-pass/telegram.svg" alt="" width="24" height="24">`,
};
function symbol(type){
  const key=['x_like','x_repost','x_quote','x_reply'].includes(type)?type:type.startsWith('x_')?'x':type;
  if(Object.hasOwn(brands,key))return `<span class="brand brand-${key}">${brands[key]}</span>`;
  const paths={
    x_reply:'<path d="M20 17a3 3 0 0 1-3 3h-6l-7 3v-6a4 4 0 0 1-1-3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v7a4 4 0 0 1-1 3Z"/><path d="M8 9h8M8 13h5"/>',
    x_like:'<path d="M12 20.7 4 13c-5.8-6 2-13 8-6.5 6-6.5 13.8.5 8 6.5Z"/>',
    x_repost:'<path d="M2 9l4-4 4 4M6 5v11c0 1.7 1.3 3 3 3h4m9-4-4 4-4-4m4 4V8c0-1.7-1.3-3-3-3h-4"/>',
    x_quote:'<path d="M8 18 4 21v-5a8.6 8.6 0 0 1-2-5.5C2 5 7 2 12 2s10 3 10 8.5S17 19 12 19c-1.6 0-3-.3-4-1Z"/><path d="M8 8h2v3L8 13m6-5h2v3l-2 2"/>',
    visit:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
    question:'<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>'
  };
  return paths[type]?`<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${paths[type]}</svg>`:esc(icons[type]||'+');
}
// Move a stale confirmation out of the way as soon as the next step opens.
app.addEventListener('click',e=>{
  if(e.target.closest('[data-expand],.x-task'))$('#toast').hidden=true;
},true);
const giveawayLink='https://bullenciaga.com/campaigns/herd';
const picks=[
  {number:349,text:'the cap fits over the horns. that settles it.'},
  {number:759,text:'the other two look like they have outstanding warrants.'},
  {number:445,text:'hoodie on. notifications off.'}
];
const xLabels={x_like:'Like on X',x_repost:'Repost on X',x_quote:'Quote on X',x_reply:'Reply on X',x_follow:'Follow on X'};
function intent(path,params){
  return 'https://x.com/intent/'+path+'?'+new URLSearchParams(params);
}
function intentLink(link,caption,role,cls='button light'){
  return `<a class="${cls}" href="${esc(link)}" data-intent="${role}" target="_blank" rel="noopener noreferrer">${esc(caption)} ↗</a>`;
}
function shareButton(){
  const url=intent('tweet',{text:'three bulls, three winners. which one would you take home?',url:giveawayLink});
  return `<div class="herd-share">${intentLink(url,'Share on X','share','text-link')}<button class="text-link share-page" type="button" data-share-herd>Copy link</button></div>`;
}
app.addEventListener('click',async e=>{
  if(e.target.closest('[data-share-herd]')){
    try{await navigator.clipboard.writeText(giveawayLink);toast('Giveaway link copied.');}
    catch{prompt('Copy the giveaway link',giveawayLink);}
    return;
  }
  const link=e.target.closest('a[data-intent]');
  // Keep the original anchor for mobile app handoff, blocked windows and modifier clicks.
  if(!link||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||
    !matchMedia('(pointer: fine) and (min-width: 800px)').matches||link.origin!=='https://x.com')return;
  let win;
  try{
    win=window.open('about:blank','_blank','popup,width=600,height=720,scrollbars=yes,resizable=yes');
    if(!win)return;
    win.opener=null;
    win.location.replace(link.href);
    e.preventDefault();
  }catch{win?.close();}
});
function quotePicker(id,original){
  return `<fieldset class="quote-picks" data-picks data-original="${esc(original||'')}">
    <legend>Who are you taking home?</legend>
    <div>${picks.map(({number})=>`<label><input type="radio" name="bull-${esc(id)}" value="${number}"><img width="112" height="112" alt="" src="/assets/giveaways/guest-pass/herd-${number}.webp"><span>#${number}</span></label>`).join('')}</div>
    <div data-quote-edit hidden>
      <label>Your quote <textarea data-caption rows="3" maxlength="225" placeholder="Why this bull?"></textarea></label>
      <small data-quote-hint>Keep #bullenciaga and your own words. Your pick doesn’t change the draw.</small>
      ${original?`<div class="compose-controls">${intentLink(intent('tweet',{url:original}),'Quote on X','x_quote','button')}<button type="button" data-copy-quote class="text-link">Copy text</button></div><small>Plain link in X? Copy your text, open the original and choose Repost → Quote.</small>`:'<small>Preview only. You’ll be able to quote the launch post when it’s linked.</small>'}
    </div>
  </fieldset>`;
}
const giveawayTag=/(?:^|[^\p{L}\p{N}\p{M}_#@])#bullenciaga(?![\p{L}\p{N}\p{M}_])/iu;
function postText(value){
  const text=value.trim();
  return giveawayTag.test(text.replace(/(?:https?:\/\/|www\.)\S+/giu,' '))?text:text+'\n\n#bullenciaga';
}
function hasWords(value){
  const words=value.normalize('NFKC').replace(/\p{Cf}/gu,'')
    .replace(/(?:https?:\/\/|www\.)[^\s]+/giu,' ')
    .replace(/(?:^|\s)[\p{L}\d-]+(?:\.[\p{L}\d-]+)*\.[a-z]{2,}(?:\/\S*)?(?=\s|$)/giu,' ')
    .replace(/[#@$][\p{L}\p{M}\p{N}_]+/gu,' ');
  return /\p{L}/u.test(words);
}
function updateReply(input){
  const box=input.closest('.x-task'),link=$('[data-intent=x_reply]',box);
  const valid=hasWords(input.value);
  const params={in_reply_to:input.dataset.reply};
  if(valid)params.text=postText(input.value);
  link.href=intent('tweet',params);
  link.hidden=!valid;
  $('[data-empty-reply]',box).hidden=valid;
}
const quoteDrafts=new WeakMap();
function updatePick(box,chosen){
  const radio=$('input:checked',box);
  $('[data-quote-edit]',box).hidden=!radio;
  if(!radio)return;
  const pick=picks.find(x=>x.number===Number(radio.value));
  const field=$('[data-caption]',box);
  const captions=quoteDrafts.get(box)||new Map();
  if(chosen)field.value=captions.get(pick.number)??`#${pick.number}. ${pick.text}\n\n#bullenciaga`;
  if(field.clientWidth){
    field.style.height='auto';
    field.style.height=Math.min(245,field.scrollHeight+2)+'px';
  }
  captions.set(pick.number,field.value);
  quoteDrafts.set(box,captions);
  const a=$('[data-intent=x_quote]',box);
  if(a){
    const valid=hasWords(field.value);
    a.hidden=!valid;
    a.href=intent('tweet',{text:valid?postText(field.value):'',url:box.dataset.original});
    $('[data-copy-quote]',box).disabled=!valid;
    $('[data-quote-hint]',box).textContent=valid?'Keep #bullenciaga and your own words. Your pick doesn’t change the draw.':'Add your own words to quote this post.';
  }
}
app.addEventListener('input',e=>{
  if(e.target.matches('[data-reply]'))updateReply(e.target);
  const box=e.target.closest('[data-picks]');
  if(box){updatePick(box,e.target.matches('input[type=radio]'));const reset=$('#reset-demo');if(reset)reset.disabled=false;}
});
app.addEventListener('click',async e=>{
  const btn=e.target.closest('[data-copy-quote]');if(!btn)return;
  const field=$('[data-caption]',btn.closest('[data-picks]'));
  try{await navigator.clipboard.writeText(postText(field.value));toast('Quote text copied.');}
  catch{field.focus();field.select();}
});

function proofInput(block){
  const field=$('[data-evidence]',block);
  return field?.closest('.proof-link')?.open===false?'':field?.value.trim()||'';
}
function xActivity(a,linked,e){
  const quote=a.type==='x_quote',reply=a.type==='x_reply';
  const original=a.launchAt?'https://x.com/bullenciagahq/status/'+a.targetId:'https://x.com/i/status/'+a.targetId;
  const picker=quote&&campaign.slug==='herd'&&campaign.prizes.length===3&&campaign.prizes.every(prizeArt);
  const replyName=reply&&campaign.slug==='herd'&&a.id==='x-reply';
  const target=a.type==='x_follow'?intent('follow',{user_id:a.targetId}):
    a.type==='x_like'?intent('like',{tweet_id:a.targetId}):
    a.type==='x_repost'?intent('retweet',{tweet_id:a.targetId}):
    reply?intent('tweet',{in_reply_to:a.targetId}):intent('tweet',{url:original});
  const kind=quote?'quote':'reply';
  const verify=progress?.testMode?'Test verification':({x_quote:'Verify quote',x_reply:'Verify reply',x_like:'Verify like',x_repost:'Verify repost',x_follow:'Verify follow'})[a.type];
  return `<div class="x-task">
    ${picker?quotePicker(a.id,original):''}
    ${replyName?`<label class="reply-name">Your bull’s name<input type="text" data-reply="${esc(a.targetId)}" maxlength="96" autocomplete="off"></label>
      <small>We’ll add #bullenciaga. Keep the tag and your own words when posting.</small>`:''}
    <div class="compose-controls">
      ${replyName?`<button type="button" class="button" disabled data-empty-reply>Reply on X ↗</button><a class="button" data-intent="x_reply" hidden target="_blank" rel="noopener noreferrer" href="${esc(target)}">Reply on X ↗</a>`:picker?'':intentLink(target,xLabels[a.type],a.type,'button')}
      <a class="text-link" href="${esc(a.target)}" target="_blank" rel="noopener noreferrer">${a.type==='x_follow'?'View profile':'Original post'} ↗</a>
    </div>
    <p class="status-message">${!linked?'Connect the X account you used to verify this action.':quote||reply?'Already posted? Verify your '+kind+' here.':'Already done this? You can verify it directly.'}</p>
    <div data-check-error role="status" hidden></div>
    ${reply||quote?`<details class="proof-link"><summary>Paste your ${kind} link instead</summary>
      <label>Link to your ${kind}<input type="url" autocomplete="off" inputmode="url" data-evidence="${esc(a.id)}" value="${esc(e?.evidence||'')}" maxlength="1200" placeholder="https://x.com/yourname/status/…"></label>
      <small>Use Share → Copy link on your own ${kind}. Leave this empty to search X.</small></details>`:''}
    <div class="action-controls">
      <button class="button ${linked?'light':''}" data-connect="x">${linked?'Reconnect X':me.authenticated?'Connect X':'Continue with X'}</button>
      <button class="button ${linked?'':'light'}" data-claim="${esc(a.id)}" ${linked?'':'hidden'} ${progress?.testMode?'data-test-check':''}>${verify}</button>
    </div></div>`;
}

function explainDemo(){
  $('#rules-content').innerHTML='<h2>How entries work</h2><p>When a giveaway opens, sign in and accept its rules. Each approved point adds one entry to the draw. You can choose which activities to complete.</p><h3>On X</h3><p>Like the original for 2 points, repost for 3, quote for 5 or reply directly for 1. Each counts once. Choose a bull for your quote, add your own words and include #bullenciaga in your quote or reply. Your pick doesn’t change the draw. A link by itself isn’t a quote.</p><p>After posting, come back to verify. If your quote or reply hasn’t appeared yet, paste the link to your own post. Opening X never earns points.</p><h3>Claims and reviews</h3><p>Some activities are checked automatically. If a team member has to check your claim, it stays pending until approved.</p><h3>Preview mode</h3><p>Try any activity without making a real submission. No points are saved. Share on X opens an optional draft that you control. Sharing the page earns no entries.</p>';
  $('#rules-dialog').showModal();
}
function renderDemo(){
  const tried=new Set(),total=passActions.reduce((n,a)=>n+a.points,0);
  document.title='Take a Bull Home · Giveaway preview — BULLENCIAGA';
  if(demo){$('#account-button').textContent='All campaigns';$('#account-button').onclick=()=>location.assign('/campaigns');}
  app.innerHTML=`<div class="page demo-page"><div class="detail-layout">
    <section class="pass-intro">
      <div class="pass-kicker">Giveaway <span>Preview only</span></div>
      <h1>Take a Bull Home</h1>
      <p>Three HERD NFTs. Three different winners. Pick your steps below to see how to enter for free.</p>
      ${prizeStrip(guestPrizes)}
      <section class="draw-window"><div class="window-head"><strong>25 people minimum</strong><span>Preview</span></div><p>Each person with at least one approved entry counts once. If fewer than 25 qualify by the deadline, entries stay open until we reach 25, then for 24 more hours.</p><p>Winners will be contacted privately by X or email.</p></section>
      <div class="pass-meta">${shareButton()}
      <button class="text-link" id="open-rules">How it works <span aria-hidden="true">↗</span></button></div></section>
    <section class="entry-panel"><div class="demo-header"><div class="section-top"><h2>Ways to enter</h2><button class="text-link" id="reset-demo">Reset</button></div>
    <div class="meter-text"><span id="completed"></span><strong aria-live="polite" id="tried"></strong></div><progress aria-label="Example points" max="${total}" value="0"></progress></div>
    ${passActions.map(a=>`<div class="action-row"><button class="action-summary" aria-expanded="false" data-expand="${a.id}" aria-controls="panel-${a.id}"><span class="action-icon">${symbol(a.type)}</span><span class="action-name"><strong>${a.label}</strong><small>${modeLabel(a)}</small></span><span class="action-points">+${a.points}</span></button><div class="action-body" id="panel-${a.id}" hidden><p>${a.instructions}</p>${a.type==='x_quote'?quotePicker(a.id,null):''}<button class="button" data-try="${a.id}">Try this step</button></div></div>`).join('')}
    <p class="demo-note">Try a step to see how points add up. No entries are saved in this preview.</p></section></div></div>`;
  function sync(){
    const points=passActions.reduce((n,a)=>n+(tried.has(a.id)?a.points:0),0);
    $('#completed').textContent=tried.size+' of '+passActions.length+' complete';
    $('#tried').textContent=points+' / '+total+' points';
    $('progress').value=points;$('#reset-demo').disabled=!tried.size&&!$('[data-picks] input:checked');
    for(const a of passActions){
      const on=tried.has(a.id),b=$('[data-expand="'+a.id+'"]');
      b.querySelector('.action-points').textContent=(on?'✓ ':'+')+a.points;
      b.querySelector('small').textContent=on?'Completed in preview':modeLabel(a);
      $('[data-try="'+a.id+'"]').textContent=on?'Undo this step':'Try this step';
    }
  }
  function toggle(b,open){b.setAttribute('aria-expanded',String(open));document.getElementById(b.getAttribute('aria-controls')).hidden=!open;}
  app.querySelectorAll('[data-expand]').forEach(b=>b.onclick=()=>{const open=b.getAttribute('aria-expanded')==='false';app.querySelectorAll('[data-expand]').forEach(x=>toggle(x,open&&x===b));});
  app.querySelectorAll('[data-try]').forEach(b=>b.onclick=()=>{const id=b.dataset.try;if(tried.has(id))tried.delete(id);else tried.add(id);sync();const row=$('[data-expand="'+id+'"]');toggle(row,false);row.focus({preventScroll:true});});
  $('#reset-demo').onclick=()=>{tried.clear();for(const box of app.querySelectorAll('[data-picks]')){quoteDrafts.delete(box);box.querySelectorAll('input').forEach(r=>r.checked=false);$('[data-caption]',box).value='';updatePick(box,false);}sync();app.querySelectorAll('[data-expand]').forEach(b=>toggle(b,false));$('[data-expand]').focus({preventScroll:true});};
  $('#open-rules').onclick=explainDemo;sync();
}
async function landing(){
  const {campaigns}=await api('/campaigns');
  if(!campaigns.length)return renderDemo();
  const groups=[['Open now',['live']],['Coming up',['upcoming']],['Paused',['paused']],['Past campaigns',['ended','closed','drawn']]];
  app.innerHTML='<div class="page directory"><div class="section-top"><h1>Campaigns</h1><a class="text-link" href="/campaigns/preview">Try an example ↗</a></div>'+
    groups.map(([name,states])=>{const rows=campaigns.filter(c=>states.includes(statusFor(c)));return rows.length?'<section><h2>'+name+'</h2><div class="campaign-grid">'+rows.map(tile).join('')+'</div></section>':'';}).join('')+'</div>';
}
function currentEntry(a){
  if(!progress)return null;let period='once';if(a.frequency==='daily'){const ps=new Intl.DateTimeFormat('en',{timeZone:campaign.timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts();period=['year','month','day'].map(k=>ps.find(p=>p.type===k).value).join('-');}
  return progress.entries.find(e=>e.action_id===a.id&&e.period===period);
}
function modeLabel(a){return {launch:'Waiting for the launch post',bot:'BULLENBOT membership check',account:'Email verification',api:a.type==='discord_join'?'Membership check':a.type.startsWith('x_')?'Verified through X':'Platform check',review:'Organizer review',visit:'Link visit',answer:'Instant answer check',confirmation:'Confirmed email opt-in',automatic:'Free entry'}[a.mode];}
function renderAction(a){
  if(a.mode==='launch')return `<div class="action-row"><div class="action-summary waiting-post"><span class="action-icon">${symbol(a.type)}</span><span class="action-name"><strong>${esc(a.label)}</strong><small>Waiting for the launch post</small></span><span class="action-points">+${a.points}</span></div></div>`;
  const e=currentEntry(a),done=e?.status==='approved',pending=e?.status==='pending',ig=a.type==='instagram_comment'&&a.mode==='api',nl=a.mode==='confirmation';
  const provider=config?.actions[a.type]?.provider;
  const linked=me.accounts?.some(x=>x.provider===provider);
  const bot=a.mode==='bot'&&!done&&!pending;
  const account=a.mode==='account', verify=account&&!linked&&!done;
  const onDisplay=account&&campaign.slug==='herd';
  const instructions=onDisplay&&!done?(linked?'Your on display. email is verified. Claim your entries below.':'Verify the email shown under Your account in on display. You can also create a new account here.'):a.instructions;
  const useX=a.mode==='api'&&Object.hasOwn(xLabels,a.type)&&(!done||progress?.testMode)&&!pending;
  const previous={discord_join:'Existing members qualify. No need to rejoin.',telegram:a.mode==='bot'?'Already a member? Get a campaign code below.':'Existing members qualify.'};
  const known=previous[a.type]&&['api','bot'].includes(a.mode)&&!done&&!pending;
  const label=account?'on display.':a.type==='youtube'?'YouTube':a.type.startsWith('x_')?'X':a.type.startsWith('instagram')?'Instagram':a.type==='telegram'?'Telegram':a.type==='discord_join'?'Discord':'page';
  return `<div class="action-row"><button class="action-summary" data-expand="${esc(a.id)}" aria-controls="entry-${esc(a.id)}" aria-expanded="false"><span class="action-icon">${symbol(a.type)}</span><span class="action-name"><strong>${esc(a.label)}</strong><small>${a.addedAt?'Bonus · ':''}${done?'Completed':esc(modeLabel(a))}${a.frequency==='daily'?' · daily':''}${e&&!done?' · '+esc(e.status):''}</small></span><span class="action-points">${done?'✓ '+a.points:pending?'Pending':'+'+a.points}</span></button><div class="action-body" id="entry-${esc(a.id)}" data-action-body="${esc(a.id)}" hidden>${known?`<p class="existing-member">${previous[a.type]}</p>`:''}<p>${esc(instructions||'Complete this action to earn entries.')}${a.addedAt?' Added '+esc(date(a.addedAt,campaign.timeZone))+'.':''}</p>${e?.note?`<div class="notice">${esc(e.note)}</div>`:''}
  ${useX?xActivity(a,linked,e):`
  ${bot?`<div class="bot-code"><a class="button light" href="https://t.me/bullenciaga" target="_blank" rel="noopener noreferrer">Open Telegram group ↗</a><button type="button" class="button light" data-tgbot="${esc(a.id)}">Get campaign code</button><div data-tgpanel="${esc(a.id)}" hidden><a target="_blank" rel="noopener noreferrer" class="button" data-tgchat="${esc(a.id)}">Open BULLENBOT ↗</a><p>Press Start in the private chat, copy the campaign code, then return to this tab within 10 minutes.</p><label>Campaign code<input type="text" data-tgcode="${esc(a.id)}" maxlength="64" autocomplete="off" spellcheck="false" autocapitalize="none" placeholder="Paste from BULLENBOT"></label><small>Never enter a Telegram sign-in code here.</small></div></div>`:''}
  ${a.mode==='review'?`<label>Post URL, proof link or evidence<textarea data-evidence="${esc(a.id)}" maxlength="3000" placeholder="Your handle, post link and supporting details">${esc(e?.evidence||'')}</textarea></label>`:''}
  ${a.mode==='answer'&&!done?`<label class="field">Your answer or code<input data-answer="${esc(a.id)}" maxlength="200" autocomplete="off"></label><p class="status-message">Capitalization and extra spaces do not matter. Five attempts per ten minutes.</p>`:''}
  ${ig?`<label class="field">Your Instagram username<input data-igusername="${esc(a.id)}" maxlength="30" placeholder="yourusername" autocapitalize="none"></label><button class="button light" data-igcode="${esc(a.id)}" ${done?'disabled':''}>Get my comment code</button><div data-igprompt="${esc(a.id)}" class="notice" hidden></div><p class="status-message">Add your personal code as a separate word in a new comment. We check the post, author and time directly with Instagram.</p>`:''}
  ${nl?'<p class="status-message">An optional House newsletter subscription. Entries require your permission and an email confirmation code. You can unsubscribe later without losing earned entries.</p>':''}
  <div class="action-controls">${a.target&&!bot&&!onDisplay?`<a class="button light" href="${esc(a.target)}" target="_blank" rel="noopener noreferrer" data-visit="${esc(a.id)}">Open ${label} ↗</a>`:''}${a.mode==='api'&&!ig&&!done?`<button class="button ${linked?'light':''}" data-connect="${esc(provider)}">${linked?'Reconnect':'Connect'} ${label}</button>`:''}<button class="button" data-claim="${esc(a.id)}" ${bot||(a.type==='discord_join'&&a.mode==='api'&&!linked&&!done)?'hidden':''} ${done||pending?'disabled':''}>${bot?'Check membership':verify?'Verify email':account&&!done?'Claim account points':done?'Entries earned':pending?'Awaiting review':a.mode==='review'?'Submit evidence':nl?'Confirm subscription':a.mode==='api'?'Check & claim':'Claim entries'}</button></div>${a.mode==='review'?'<p class="status-message">Points count after the organizer approves your evidence.</p>':''}${a.mode==='visit'?'<p class="status-message">Open the link first. Return in five seconds to claim.</p>':''}`}</div></div>`;
}
export function closeLabel(c){
  const w=c.window;
  if(w?.phase==='extended')return 'Extended until '+w.minimum+' people qualify, then 24 more hours';
  const t=w?.closesAt||c.endsAt;
  if(w?.phase==='scheduled'&&w.qualified<w.minimum)return 'Scheduled deadline '+date(t,c.timeZone)+' · '+c.timeZone;
  return (c.status==='closed'||w?.phase==='closed'?'Closed ':'Closes ')+date(t,c.timeZone)+' · '+c.timeZone;
}
export function thresholdPanel(c){
  const w=c.window;if(!w)return '';
  const count=fmt(w.qualified),total=fmt(w.minimum);
  const title={draft:'Minimum to draw',upcoming:'Minimum to draw',scheduled:'Qualified entrants',extended:'Extended entry',final:'Final 24 hours',closed:'Entries closed'}[w.phase];
  const remaining=Math.max(0,w.minimum-w.qualified);
  let detail=`At least ${total} people must earn a point. If we’re short at the deadline, entries stay open until ${total} qualify, then for 24 more hours.`;
  if(w.phase==='scheduled'&&!remaining)detail='Minimum reached. Entries close at the scheduled time.';
  if(w.phase==='extended')detail=`${fmt(remaining)} more ${remaining===1?'person':'people'} needed. Once ${total} qualify, everyone has 24 more hours to enter.`;
  if(w.phase==='final')detail='Minimum reached. The clock is running for everyone, including new entrants.';
  if(w.phase==='closed')detail=c.draw?'The draw is complete.':'The minimum was met. No new entries are accepted.';
  return `<section class="draw-window" aria-label="Giveaway progress"><div class="window-head"><strong>${title}</strong><span>${count} / ${total}</span></div>
    <progress max="${w.minimum}" value="${Math.min(w.minimum,w.qualified)}" aria-label="People with at least one approved point"></progress>
    <p>${detail}</p>${!['extended','draft'].includes(w.phase)?`<div class="window-time">${esc(closeLabel(c))}<span data-countdown></span></div>`:''}</section>`;
}
let clockId=0;
function watchWindow(c){
  clearInterval(clockId);
  if(!c.window||c.draw)return;
  let next=0,polling=false;
  let measured=c.window.serverNow-Date.now();
  function paint(){
    const now=Date.now()+measured;
    const w=c.window;
    const cutoff=w.phase==='upcoming'?Date.parse(c.startsAt):w.closesAt?Date.parse(w.closesAt):Infinity;
    const cell=$('[data-countdown]');
    if(cell&&w.phase==='final'){
      const left=Math.max(0,Math.ceil((cutoff-now)/1000));
      cell.textContent=[Math.floor(left/3600),Math.floor(left/60)%60,left%60].map(n=>String(n).padStart(2,'0')).join(':')+' left';
    }
    return now>=cutoff&&w.phase!=='closed';
  }
  let refreshed=false,checked=Date.now();
  paint();
  clockId=setInterval(async()=>{
    if(campaign!==c||document.hidden||polling)return;
    const expired=paint();
    if(!(expired&&!refreshed)&&Date.now()-checked<45000)return;
    if(next>Date.now())return;
    polling=true;next=Date.now()+5000;
    try{
      const latest=await api('/campaigns/'+c.slug);
      if(campaign!==c||!latest.window)return;
      checked=Date.now();refreshed=expired;
      if(latest.status!==c.status||latest.revision!==c.revision||latest.window.phase!==c.window.phase||Boolean(latest.draw)!==Boolean(c.draw)){
        await loadDetail();return;
      }
      measured=latest.window.serverNow-checked;
      if(latest.window.qualified!==c.window.qualified){
        c.window=latest.window;
        $('.draw-window')?.replaceWith(fragment(thresholdPanel(c)));
        const num=$('[data-qualified]');if(num)num.textContent=fmt(c.window.qualified);
      }
      paint();
    }catch{if(expired){const el=$('[data-countdown]');if(el)el.textContent='Checking deadline…';}}
    finally{polling=false;}
  },1000);
}
function fragment(html){
  const t=document.createElement('template');t.innerHTML=html;return t.content;
}
function contactPicker(c){
  if(!c.winnerContact)return `<label class="field">Prize contact (optional)<input id="prize-contact" maxlength="200" placeholder="Email or social handle"><small>Used only to contact you about this campaign, not for marketing.</small></label>`;
  const {email,x}=progress?.contactOptions||{};
  const xOption=x?`<label><input type="radio" name="prize-channel" value="x" ${email?'':'checked'}> X · @${esc(x)}</label>`:'';
  const emailOption=email?`<label><input type="radio" name="prize-channel" value="email" checked> Email · ${esc(email)}</label>`:'';
  return `<fieldset class="prize-channel"><legend>Where should we contact you if you win?</legend>
    ${xOption}${emailOption}
    ${!x&&config.providers.x?.configured?`<button type="button" class="${email?'text-link':'button light'}" id="contact-x">${email?'Use X instead':'Connect X'}</button>`:''}
    ${!email&&config.email?.configured?`<button type="button" class="${x?'text-link':'button light'}" id="contact-email">${x?'Use email instead':'Verify email'}</button>`:''}
    <small>Only winners will be asked privately for a public Solana address.</small></fieldset>`;
}

function xFirst(){
  return Boolean(config?.providers?.x?.oauth&&config.providers.x.configured);
}
function xButton(attrs){
  return `<button type="button" class="button x-first" ${attrs}>${symbol('x_follow')}Continue with X</button>`;
}
function signInPrompt(c){
  if(c.slug==='herd'&&xFirst()){
    return `<div class="auth-start">
      ${xButton('id="join-x"')}
      <button type="button" id="join-signin" class="text-link" aria-haspopup="dialog">Email or other sign-in options</button>
    </div>`;
  }
  return '<p>Sign in to save your entries. Existing followers and members qualify.</p><button class="button" id="join-signin">Sign in to take part ↗</button>';
}
function entryHeading(c,joined,open){
  if(c.slug!=='herd'){
    return `<div class="panel-top"><p class="eyebrow">Your progress</p><h2>Ways to enter</h2><div class="stat-grid"><div><strong>${fmt(progress?.stats.points)}</strong><small>Your entries</small></div><div><strong>${fmt(progress?.stats.pending)}</strong><small>In review</small></div><div><strong data-qualified>${fmt(c.window?.qualified??c.stats.entrants)}</strong><small>${c.window?'Qualified':'Entrants'}</small></div></div></div>`;
  }
  const done=c.actions.filter(a=>currentEntry(a)?.status==='approved').length;
  const referrals=progress?.entries.filter(e=>e.action_id==='referral'&&e.status==='approved').length||0;
  const count=fmt(c.actions.length);
  const title=progress?.testMode?'Test mode':joined?'Your progress':'Ways to enter';
  const stats=joined&&!joined.disqualified?`<div class="stat-grid">
    <div><strong>${fmt(progress.stats.points)}</strong><small>${progress.testMode?'Test points':'Your entries'}</small></div>
    <div><strong>${fmt(done)}<span> / ${count}</span></strong><small>Actions done</small></div>
    ${c.referral.enabled?`<div><strong>${fmt(referrals)}</strong><small>Referrals</small></div>`:''}
    ${progress.stats.pending?`<div><strong>${fmt(progress.stats.pending)}</strong><small>In review</small></div>`:''}
  </div>`:'';
  return `<div class="panel-top"><div class="entry-heading"><h2>${title}</h2>${!joined&&open?`<span>${count} ${c.actions.length===1?'action':'actions'}</span>`:''}</div>${stats}</div>`;
}
function joinPanel(c,joined,open,status){
  if(demo)return '<p>Try opening the actions below. This example never saves claims.</p>';
  if(!open)return `<p>${status==='upcoming'?'Entries open soon.':status==='paused'?'The organizer has paused this campaign.':'This campaign is no longer accepting entries.'}</p>`;
  if(!me.authenticated)return signInPrompt(c);
  if(!joined)return `${contactPicker(c)}
    <div class="check-label"><input type="checkbox" id="consent"><span><label for="consent">I meet the eligibility requirements and agree to the</label> <button type="button" class="text-link" id="consent-rules">rules and privacy notice</button>.</span></div>
    <button class="button" id="join-campaign">Join the campaign ↗</button>`;
  if(progress?.testMode)return '<p class="test-notice">You can repeat X checks without saving a claim. This account is excluded from public totals, referrals and the draw.</p>';
  if(joined.disqualified)return '<p>This entrant has been excluded. Contact the organizer if you believe this is a mistake.</p>';
  return '<p>You’re in. Choose your actions below. Each approved point is one entry in the draw.</p>';
}
function invitePanel(c,joined){
  if(!c.referral.enabled||progress?.testMode)return '';
  const {points,cap}=c.referral;
  const link=location.origin+'/campaigns/'+c.slug+'?ref='+encodeURIComponent(joined?.code||'');
  const checks=c.slug==='herd'
    ?'Your friend must join through your link and verify an X action, Telegram membership or Discord membership. Visits, account creation and secret codes alone don’t count.'
    :'Your friend must join through your link and complete a platform check, a confirmed newsletter opt-in or an organizer-approved action.';
  return `<section class="referral-box" id="invite-friend"><h3>Invite a friend</h3>
    <p>Earn <strong>${fmt(points)} ${points===1?'entry':'entries'} per friend</strong> for up to ${fmt(cap)} ${cap===1?'friend':'friends'}. ${checks}</p>
    ${joined&&!joined.disqualified?`<div class="referral-link"><input readonly aria-label="Your referral link" value="${esc(link)}"><button class="button light" id="copy-referral">Copy invitation</button></div>`:'<small>Your personal invitation link appears after you join.</small>'}
  </section>`;
}

// Keep one set of form fields across rotations, with sign-in visible above the fold on phones.
const narrowCampaign=matchMedia('(max-width:760px)');
function placeEntryForm(){
  const form=$('.herd-live .join-box.before-entry');
  const prizes=$('.herd-live .detail-copy .herd-prizes');
  if(!form||!prizes)return;
  const anchor=narrowCampaign.matches?prizes:$('.herd-live .panel-top');
  if(anchor.nextElementSibling!==form)anchor.after(form);
}
narrowCampaign.addEventListener('change',placeEntryForm);
function focusJoin(){
  const form=$('.join-box');
  if(!form)return;
  form.scrollIntoView({block:'center'});
  $('#consent')?.focus({preventScroll:true});
}

function actionContext(block){
  if(!block)return null;
  const link=proofInput(block);
  return {
    id:block.dataset.actionBody,user:me.user?.id,expires:Date.now()+600000,
    number:$('[data-picks] input:checked',block)?.value,
    reply:$('[data-reply]',block)?.value.slice(0,96),
    caption:$('[data-caption]',block)?.value?.slice(0,225),
    link:/^https:\/\/(?:(?:www|mobile)\.)?(?:x|twitter)\.com\//i.test(link)?link.slice(0,512):''
  };
}
function restoreAction(prior){
  if(!prior||prior.expires<=Date.now()||(prior.user&&prior.user!==me.user?.id)||
    !campaign.actions.some(a=>a.id===prior.id))return;
  const block=$('[data-action-body="'+prior.id+'"]');
  if(!block)return;
  const row=block.previousElementSibling;
  if(block.hidden)row.click();
  const reply=$('[data-reply]',block);
  if(reply&&typeof prior.reply==='string'){reply.value=prior.reply;updateReply(reply);}
  const evidence=$('[data-evidence]',block);
  if(evidence&&prior.link){
    evidence.value=prior.link;
    const panel=evidence.closest('details');if(panel)panel.open=true;
  }
  const box=$('[data-picks]',block);
  if(box&&picks.some(x=>String(x.number)===prior.number)){
    $('input[value="'+prior.number+'"]',box).checked=true;
    $('[data-caption]',box).value=prior.caption||'';
    updatePick(box,false);
  }
  row.scrollIntoView({block:'start'});
}

// The House named these three picks off-site. Keep the published rules and
// the campaign ledger intact. Any later Studio result uses its own renderer.
const pickedHerd = [
  ['HERD #349','463d4d4b'],
  ['HERD #759','2eb0d47a'],
  ['HERD #445','7826584e']
];
function hasHousePicks(c){
  return !demo && c.id==='0a3d6081-5fbd-4786-b895-a6cea045e2f0' &&
    c.slug==='herd' && !c.draw && c.status==='closed' && c.window?.phase==='closed' &&
    c.prizes.length===3 && pickedHerd.every(([name],i)=>c.prizes[i].name===name && c.prizes[i].quantity===1);
}
function displayHousePicks(c){
  const cards=pickedHerd.map(([name,id],i)=>{
    const art=prizeArt(c.prizes[i]);
    return `<article class="pick">
      <button type="button" class="prize-card" data-piece="${name}" aria-label="View ${name}" aria-haspopup="dialog">
        <img src="${art.src}" width="1024" height="1024" alt="${name}, ${esc(art.description)}">
        <span>${name} <b aria-hidden="true">↗</b></span>
      </button>
      <p>Entrant <strong>${id}</strong></p>
    </article>`;
  }).join('');
  const myId=me.authenticated&&progress?.member?me.user.id.slice(0,8):'';
  app.innerHTML=`<div class="page herd-results">
    <div class="breadcrumb"><a href="/campaigns">Campaigns</a><span>/</span><span>${esc(c.title)}</span></div>
    <div class="result-head">
      <div><p class="eyebrow">${badge('closed')} <span aria-hidden="true">/</span> House Picks</p>
        <h1>${esc(c.title)}</h1></div>
      <p>${fmt(c.window.qualified)} qualified entrants &nbsp;·&nbsp; ${fmt(c.stats.points)} entries</p>
    </div>
    <section class="herd-prizes result-picks" aria-label="House picks">${cards}</section>
    <div class="result-info">
      <div><h2>Thank you, bulls.</h2>
      <p>Congratulations to everyone taking a bull home.</p></div>
      <div>
        <p>${myId?'Your entrant ID is <strong>'+esc(myId)+'</strong>. ':''}If your ID is listed, contact <a href="https://x.com/bullenciagahq" target="_blank" rel="noopener noreferrer">@bullenciagahq</a> or <a href="mailto:contact@bullenciaga.com">contact@bullenciaga.com</a> privately within seven days of this announcement. We’ll never ask for payment or a private key.</p>
        <button class="text-link" id="open-rules">How we picked · Rules &amp; privacy ↗</button>
      </div>
    </div>
  </div>`;
  $('#open-rules').onclick=()=>{
    showRules();
    $('#rules-content h2').insertAdjacentHTML('afterend',`<h3>House picks</h3>
      <p>We kept the first two names from a local draw. For HERD #445, we drew again to reach the recipient on X, even though entrants with a verified email were eligible. These are House Picks. Studio has no draw record for them.</p>`);
  };
}

function renderDetail(){
  const c=campaign,status=statusFor(c),joined=progress?.member,open=status==='live';
  if(hasHousePicks(c))return displayHousePicks(c);
  app.innerHTML=`<div class="page">${demo?'<div class="demo-strip">EXAMPLE ONLY · No active prize, no saved entries. Create your own campaign in the owner studio.</div>':''}<div class="breadcrumb"><a href="/campaigns">Campaigns</a><span>/</span><span>${esc(c.title)}</span></div><div class="detail-layout"><section>${prizeStrip(c.prizes)||`<img class="detail-image" src="${esc(c.cover)}" alt="${esc(c.title)} campaign artwork">`}<div class="detail-copy">${badge(demo?'example':status)}<h1>${esc(c.title)}</h1><p>${esc(c.description)}</p>${c.slug==='herd'?shareButton():''}<div class="prize-list">${c.prizes.map((p,i)=>`<div class="prize-row"><b>${String(i+1).padStart(2,'0')}</b><div><h3>${esc(p.name)}${p.quantity>1?' × '+p.quantity:''}</h3><p>${esc(p.description)}</p></div></div>`).join('')}</div><div class="details-meta"><p>Opens ${esc(date(c.startsAt,c.timeZone))} · ${esc(c.timeZone)}<br>${esc(closeLabel(c))}</p><p>${esc(c.eligibility)}</p><p><button class="text-link" id="open-rules">Campaign rules & privacy ↗</button></p>${c.commitment?`<p>Draw seed committed at publication.<br><span class="proof">${esc(c.commitment)}</span></p>`:''}</div>${c.draw?`<div class="notice"><h3>The draw is complete.</h3>${c.draw.winners.map(w=>`<div class="draw-winner"><strong>${esc(w.prize)}</strong>Entrant ${esc(w.participant)}<br>Draw position ${w.rank}</div>`).join('')}<button class="button light" id="public-proof">Download draw proof ↗</button></div>`:''}</div></section><section class="entry-panel">
    ${entryHeading(c,joined,open)}
    <div class="join-box${open&&!joined?' before-entry':''}">${joinPanel(c,joined,open,status)}</div>
    <div class="entry-actions">${c.actions.map(renderAction).join('')}</div>
    ${invitePanel(c,joined)}
  </section></div></div>`;
  if(c.slug==='herd'){
    $('.detail-layout').classList.add('herd-live');
    const left=$('.herd-live > section'),copy=$('.detail-copy',left),art=$('.herd-prizes',left);
    if(art&&copy){
      copy.querySelector('p').after(art);
      const info=document.createElement('details');info.className='prize-details';
      info.innerHTML='<summary>Prizes, eligibility &amp; draw details</summary>';
      const list=$('.prize-list',copy),meta=$('.details-meta',copy);
      const rules=$('#open-rules'),share=$('.herd-share',copy);
      rules.textContent='Rules & privacy ↗';
      const tools=document.createElement('div');tools.className='pass-meta';
      tools.append(share,rules);
      list.before(tools,info);info.append(list,meta);
      const cutoff=document.createElement('p');cutoff.className='end-date';
      cutoff.textContent=(status==='upcoming'?'Opens '+date(c.startsAt,c.timeZone):'Closes '+date(c.endsAt,c.timeZone))+' · '+c.timeZone;
      if(!c.window&&['upcoming','live'].includes(status))info.before(cutoff);
    }
  }
  const left=$('.detail-layout>section:first-child .detail-copy');
  if(c.window)left?.insertAdjacentHTML('afterbegin',thresholdPanel(c));
  if(c.window&&c.slug==='herd'){
    const panel=$('.draw-window',left),info=$('.prize-details',left);
    if(panel&&info)info.before(panel);
  }
  placeEntryForm();
  watchWindow(c);
  $('#join-x')?.addEventListener('click',e=>connect('x',e.currentTarget));
  if(c.winnerContact&&!joined&&open&&me.authenticated&&!$('[name=prize-channel]:checked')&&$('#join-campaign')){
    $('#join-campaign').disabled=true;
    $('#join-campaign').textContent='Verify email or connect X first';
  }
  $('#contact-email')?.addEventListener('click',()=>{showAccount();$('#email-signin')?.click();});
  $('#contact-x')?.addEventListener('click',e=>connect('x',e.currentTarget));
  if(joined&&!joined.disqualified&&progress?.contactChannel&&open){
    $('.join-box').insertAdjacentHTML('beforeend',`<div class="member-links"><small>Prize contact · ${progress.contactChannel==='x'?'X':'Email'}</small>${c.referral.enabled&&!progress?.testMode?'<a class="text-link" href="#invite-friend">Invite friends ↓</a>':''}</div>`);
  }
  if(c.draw&&me.authenticated){
    const mine=c.draw.winners.find(w=>w.participant===me.user.id);
    if(mine&&progress?.contactChannel){
      const via=progress.contactChannel==='x'?'X':'email';
      $('.join-box').innerHTML=`<strong>You won ${esc(mine.prize)}.</strong><p>Check your ${via} for a message from the House. Respond privately within 7 days. Only your public Solana address is needed. Never send keys, codes or a fee.</p>`;
    }
  }
  $('#open-rules').onclick=showRules;$('#consent-rules')?.addEventListener('click',showRules);$('#join-signin')?.addEventListener('click',showAccount);
  $('#join-campaign')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{if(!$('#consent').checked){focusJoin();throw new Error('Read and accept the rules to join.');}const contactChannel=$('[name=prize-channel]:checked')?.value;
  if(c.winnerContact&&!contactChannel)throw new Error('Choose a verified X account or email for prize contact.');
  const resume=actionContext($('[data-action-body]:not([hidden])'));
  const ref=getRef(c.slug);await api(`/campaigns/${c.slug}/join`,{method:'POST',data:{accepted:true,revision:c.revision,ref,contactChannel,contact:$('#prize-contact')?.value||''}});await loadDetail();
  if(resume)restoreAction(resume);
  else if(c.slug==='herd')$('.entry-panel').scrollIntoView({block:'start'});
  toast('You’re in. Choose your first action.');}));
  document.querySelectorAll('[data-expand]').forEach(b=>b.onclick=()=>{const panel=document.querySelector(`[data-action-body="${b.dataset.expand}"]`);panel.hidden=!panel.hidden;b.setAttribute('aria-expanded',String(!panel.hidden));});
  document.querySelectorAll('[data-visit]').forEach(a=>a.addEventListener('click',async()=>{
    const id=a.dataset.visit,b=$('[data-claim="'+id+'"]');
    if(!open||!joined||joined.disqualified||b.disabled||c.actions.find(x=>x.id===id)?.mode!=='visit')return;
    const label=b.textContent;b.disabled=true;
    try{
      await api('/campaigns/'+c.slug+'/actions/'+id+'/visit',{method:'POST',data:{}});
      const until=Date.now()+5000;
      while(b.isConnected&&Date.now()<until){b.textContent='Claim in '+Math.ceil((until-Date.now())/1000)+'s';await new Promise(r=>setTimeout(r,500));}
    }catch(error){toast(error.message,true);}
    finally{b.disabled=false;b.textContent=label;}
  }));
  document.querySelectorAll('[data-connect]').forEach(b=>b.onclick=()=>connect(b.dataset.connect,b));
  if(new URLSearchParams(location.search).has('connection'))try{
    const key='campaign-return:'+c.id;
    const prior=JSON.parse(sessionStorage.getItem(key));
    sessionStorage.removeItem(key);
    restoreAction(prior);
  }catch{}
  document.querySelectorAll('[data-tgbot]').forEach(b=>{
    const id=b.dataset.tgbot,key='campaign-tg:'+c.id+':'+id;
    try{
      const cached=JSON.parse(sessionStorage.getItem(key));
      if(cached?.user===me.user?.id&&cached?.revision===c.revision&&cached?.expiresAt>Date.now()&&/^https:\/\/t\.me\/bullenciagabot\?start=gp_[a-zA-Z0-9_-]+$/.test(cached.url)){
        const link=$('[data-tgchat="'+id+'"]');link.href=cached.url;link.dataset.ticket=cached.id;
        $('[data-tgpanel="'+id+'"]').hidden=false;$('[data-claim="'+id+'"]').hidden=false;
        const row=$('[data-expand="'+id+'"]');row.click();
      }else sessionStorage.removeItem(key);
    }catch{}
  });
  document.querySelectorAll('[data-tgbot]').forEach(b=>b.onclick=()=>busy(b,async()=>{
    if(!open)throw new Error('Entries are closed.');if(!me.authenticated){showAccount();return;}if(!joined){focusJoin();throw new Error('Join the campaign first.');}
    const id=b.dataset.tgbot;
    const next=await api('/campaigns/'+c.slug+'/actions/'+id+'/challenge',{method:'POST',data:{}});
    const link=$('[data-tgchat="'+id+'"]');
    link.href=next.url;link.dataset.ticket=next.id;
    try{sessionStorage.setItem('campaign-tg:'+c.id+':'+id,JSON.stringify({...next,revision:c.revision,user:me.user.id}));}catch{}
    $('[data-tgcode="'+id+'"]').value='';
    $('[data-tgpanel="'+id+'"]').hidden=false;
    $('[data-claim="'+id+'"]').hidden=false;
    link.focus();
  }));
  document.querySelectorAll('[data-igcode]').forEach(b=>b.onclick=()=>busy(b,async()=>{
    if(demo){toast('This example does not contact Instagram.');return;}if(!me.authenticated){showAccount();return;}if(!joined){focusJoin();throw new Error('Join the campaign first.');}
    const id=b.dataset.igcode,username=document.querySelector(`[data-igusername="${id}"]`).value;
    const next=await api(`/campaigns/${c.slug}/actions/${id}/challenge`,{method:'POST',data:{username}});commentChallenges.set(id,next.id);
    const prompt=document.querySelector(`[data-igprompt="${id}"]`);prompt.innerHTML=`<p>Include this code as a separate word in a new comment:</p><p class="monospace">${esc(next.code)}</p><button class="button light" type="button">Copy code</button><p class="status-message">Valid for 15 minutes.</p>`;prompt.hidden=false;prompt.querySelector('button').onclick=event=>busy(event.currentTarget,async()=>{await navigator.clipboard.writeText(next.code);toast('Comment code copied.');});
  }));
  document.querySelectorAll('[data-claim]').forEach(b=>b.onclick=()=>busy(b,async()=>{
    if(demo){toast('This is a preview. No entry was submitted.');return;}if(!open)throw new Error('This campaign is not accepting entries.');if(!me.authenticated){showAccount();return;}if(!joined){focusJoin();throw new Error('Accept the rules and join before claiming entries.');}
    const action=c.actions.find(a=>a.id===b.dataset.claim);
    if(action?.mode==='account'&&!me.accounts?.some(x=>x.provider==='email')){
      await openEmail(action);return;
    }
    const block=b.closest('.action-body'),errorBox=$('[data-check-error]',block);
    if(errorBox)errorBox.hidden=true;
    const evidence=proofInput(block);
    const id=b.dataset.claim,answer=document.querySelector(`[data-answer="${id}"]`)?.value||'',challenge=$('[data-tgchat="'+id+'"]')?.dataset.ticket||commentChallenges.get(id)||'',code=$('[data-tgcode="'+id+'"]')?.value.trim()||'';
    let result;try{result=await api(`/campaigns/${c.slug}/actions/${id}/claim`,{method:'POST',data:{evidence,answer,challenge,code,...(b.hasAttribute('data-test-check')?{testOnly:true}:{})}});}catch(error){if(error.code==='CONNECT_ACCOUNT'||error.code==='RECONNECT'||error.code==='OAUTH_REQUIRED'){
      const connectButton=b.closest('.action-body')?.querySelector('[data-connect]');connectButton?.focus();
      throw new Error(error.code==='CONNECT_ACCOUNT'?'Connect the account you used, then verify the activity.':'Reconnect your account, then check again.');
    }
    const fallback=$('.proof-link',block);
    if(fallback&&errorBox){
      if(error.code==='POST_TEXT_REQUIRED'){
        errorBox.textContent=error.message;
        errorBox.hidden=false;
        errorBox.scrollIntoView({block:'nearest'});
        return;
      }
      fallback.open=true;
      errorBox.textContent=error.code==='NOT_VERIFIED'?'That post does not match your linked account, the original post or the entry window.':error.message;
      errorBox.hidden=false;
      $('[data-evidence]',block).focus();
      return;
    }
    if(error.code==='CONFIRM_NEWSLETTER'){showNewsletter(c.actions.find(a=>a.id===id));return;}throw error;}
    if(result.testOnly){toast('Verification passed. No entry was added.');return;}
    try{sessionStorage.removeItem('campaign-tg:'+c.id+':'+id);}catch{}
    await loadDetail();toast(progress?.testMode?'Test action saved.':result.status==='pending'?'Evidence received. Your points will count once reviewed.':'Entries saved.');
  }));
  $('#copy-referral')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{
    const field=$('.referral-link input');
    try{await navigator.clipboard.writeText(field.value);toast('Invitation link copied.');}
    catch{field.focus();field.select();toast('Your link is selected. Copy it to share.');}
  }));
  $('#public-proof')?.addEventListener('click',()=>download(c.slug+'-draw-proof.json',c.draw));
}
function showRules(){const c=campaign;$('#rules-content').innerHTML=`<p class="eyebrow">${esc(c.title)}</p><h2>Rules &amp; privacy</h2><h3>Campaign rules</h3><p class="pre-line">${esc(c.rules)}</p><h3>Eligibility</h3><p class="pre-line">${esc(c.eligibility)}</p><h3>Privacy</h3><p class="pre-line">${esc(c.privacy)}</p><h3>How entries work</h3><p>Each approved point is one entry. Pending, rejected, revoked or disqualified entries are excluded. Daily actions reset in ${esc(c.timeZone)}. Platform checks reflect the moment of verification. Actions marked “organizer review” are checked by a person, and visits do not verify social engagement.</p><p>${c.allowRepeatWinners?'An entrant may win more than one prize.':'Each entrant may win at most one prize.'}${hasHousePicks(c)?'':' The eligible entry snapshot and committed random seed are published with the draw, using anonymous entrant IDs.'}</p>`;$('#rules-dialog').showModal();}
async function loadDetail(){const slug=location.pathname.split('/').filter(Boolean)[1];demo=slug==='preview';if(demo)return renderDemo();
  try{campaign=await api('/campaigns/'+slug);}
  catch(err){
    if(slug!=='herd'||err.code!=='NOT_FOUND')throw err;
    demo=true;return renderDemo();
  }
  document.title=campaign.title+' · BULLENCIAGA';
  progress=!demo&&me.authenticated?await api(`/campaigns/${slug}/me`):null;renderDetail();}
function showAccount(){
  const providers=[['x','X'],['discord','Discord'],['telegram','Telegram']].filter(([id])=>config?.providers[id]?.configured);
  const wallets=[['phantom',window.phantom?.solana],['solflare',window.solflare],['backpack',window.backpack?.solana]].filter(([,p])=>p);
  const hasX=xFirst()&&!me.authenticated;
  const emailEnabled=config?.email?.configured;
  const connected=id=>me.accounts?.some(a=>a.provider===id);
  const email=()=>`<button class="button ${hasX||me.authenticated?'light':''}" id="email-signin">${connected('email')?'Verify email again':'Continue with email'}</button>`;
  const social=providers.filter(([id])=>id!=='x'||!hasX).map(([id,label])=>{
    const action=connected(id)?'Reconnect':!me.authenticated&&config.providers[id].oauth?'Continue with':'Connect';
    return `<button class="button light" data-oauth="${id}">${action} ${label}</button>`;
  });
  const walletButtons=wallets.map(([id])=>`<button class="button light" data-wallet="${id}">Sign in with ${esc(id)} ↗</button>`);
  const choices=[...(hasX?[xButton('data-oauth="x"')]:[]),...(emailEnabled?[email()]:[]),...social,...walletButtons];
  $('#account-dialog h2').textContent=me.authenticated?'Your account':'Sign in';
  $('#account-content').innerHTML=`${me.authenticated?
    `<p>Connect an account to verify an action without losing your entries.</p>${me.accounts.map(a=>`<div class="account-line"><strong>${esc(a.provider)}</strong><span>${esc(a.label)}</span></div>`).join('')}`:
    '<p>Use the same account each time to keep your entries together.</p>'}
    <div class="connect-stack">${choices.join('')}</div>
    ${wallets.length?'<p>Wallet sign-in only requests a signature. No transaction is needed.</p>':!choices.length?'<p>Open the campaign in a supported wallet browser to sign in.</p>':''}
    ${hasX?'<p class="auth-hint">We can check your activity on X. We can’t post on your behalf.</p>':''}
    ${me.authenticated?'<button class="text-link" id="newsletter-prefs">Newsletter preferences</button><br><button class="text-link" id="signout">Sign out of campaigns</button>':''}`;
  const emailButton=$('#email-signin');
  if(emailButton)emailButton.onclick=()=>busy(emailButton,async()=>{
    if(demo){toast('Email sign-in is disabled in this example.');return;}
    await openEmail();
  });
  document.querySelectorAll('[data-oauth]').forEach(b=>b.onclick=()=>connect(b.dataset.oauth,b));
  document.querySelectorAll('[data-wallet]').forEach(b=>b.onclick=()=>busy(b,async()=>{
    const provider=wallets.find(([id])=>id===b.dataset.wallet)[1];await provider.connect();const wallet=provider.publicKey.toString();
    const challenge=await api('/wallet/challenge',{method:'POST',data:{wallet}});const signed=await provider.signMessage(new TextEncoder().encode(challenge.message),'utf8');const bytes=signed.signature||signed;const signature=btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
    await api('/wallet/verify',{method:'POST',data:{id:challenge.id,signature}});me=await api('/me');accountLabel();$('#account-dialog').close();if(campaign)await loadDetail();toast('Signed in. Your entries are ready to track.');
  }));
  $('#newsletter-prefs')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{
    const state=await api('/newsletter/status');$('#account-content').innerHTML=`<h3>House newsletter</h3><p>${state.subscribed?'Subscribed as '+esc(state.email)+'. You can unsubscribe below. Earned entries remain yours.':'You are not subscribed to the House newsletter.'}</p>${state.subscribed?'<button class="button" id="newsletter-unsubscribe">Unsubscribe</button>':''}<button class="text-link account-back" id="prefs-back">Back to your account</button>`;
    $('#prefs-back').onclick=showAccount;$('#newsletter-unsubscribe')?.addEventListener('click',event=>busy(event.currentTarget,async()=>{await api('/newsletter/unsubscribe',{method:'POST',data:{own:true}});toast('You are unsubscribed.');showAccount();}));
  }));
  $('#signout')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{await api('/logout',{method:'POST',data:{}});me={authenticated:false};accountLabel();$('#account-dialog').close();if(campaign)await loadDetail();}));
  if(!$('#account-dialog').open)$('#account-dialog').showModal();
}
function showNewsletter(action,pending=null){
  const target=$('#account-content');
  target.innerHTML=pending?`<form id="newsletter-verify"><h3>Confirm your subscription.</h3><p>Enter the eight-digit code sent to ${esc(pending.email)} by on display., our shared email verification service.</p><label class="field">Confirmation code<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{8}" minlength="8" maxlength="8" required></label><button class="button full" type="submit">Confirm & claim entries</button><p class="status-message">Expires in 10 minutes. Nothing is subscribed until you confirm.</p></form>`:`<form id="newsletter-start"><h3>A little more from the House.</h3><label class="field">Email address<input name="email" type="email" autocomplete="email" maxlength="254" required></label><label class="check-label"><input name="consent" type="checkbox" required><span>${esc(action.consentText)}</span></label><p class="status-message">We will send a verification code through on display., our shared account service. Confirming creates or links that account and saves your newsletter permission here. Unsubscribe in your campaign account or from future emails.</p><button class="button full" type="submit">Send confirmation code</button></form>`;
  $('#newsletter-start')?.addEventListener('submit',e=>{e.preventDefault();busy(e.submitter,async()=>{const next=await api('/newsletter/start',{method:'POST',data:{campaign:campaign.slug,action:action.id,email:e.target.elements.email.value,consent:e.target.elements.consent.checked}});showNewsletter(action,next);});});
  $('#newsletter-verify')?.addEventListener('submit',e=>{e.preventDefault();busy(e.submitter,async()=>{await api('/newsletter/verify',{method:'POST',data:{id:pending.id,code:e.target.elements.code.value}});me=await api('/me');accountLabel();$('#account-dialog').close();await api(`/campaigns/${campaign.slug}/actions/${action.id}/claim`,{method:'POST',data:{}});await loadDetail();toast('Subscription confirmed and entries saved.');});});
  if(!$('#account-dialog').open)$('#account-dialog').showModal();target.querySelector('input')?.focus();
}
function showUnsubscribe(token){
  $('#account-content').innerHTML='<h3>Leave the newsletter.</h3><p>Unsubscribe from the House newsletter. Previously earned campaign entries remain yours.</p><button class="button" id="link-unsubscribe">Unsubscribe</button>';
  $('#link-unsubscribe').onclick=e=>busy(e.currentTarget,async()=>{await api('/newsletter/unsubscribe',{method:'POST',data:{token}});$('#account-content').innerHTML='<h3>You’re unsubscribed.</h3><p>Your newsletter preference has been saved.</p>';});
  $('#account-dialog').showModal();history.replaceState(null,'',location.pathname);
}
async function openEmail(action=null){
  const pending=await api('/email/pending');
  const dialog=$('#account-dialog');
  if(!dialog.open)dialog.showModal();
  showEmail(pending,action);
}

function showEmail(pending={pending:false},action=null){
  const dialog=$('#account-dialog'),target=$('#account-content');
  const user=me.user?.id,slug=campaign?.slug;
  const claimLabel=action?`Verify &amp; claim ${fmt(action.points)} ${action.points===1?'entry':'entries'}`:'Verify &amp; continue ↗';
  const warning='<div id="email-feedback" role="alert" hidden></div>';
  $('#account-dialog h2').textContent=pending.pending?'Check your email':action?'Verify your email':'Continue with email';
  target.innerHTML=pending.pending?`<form class="email-form" id="email-verify">
    <p>Enter the eight-digit code sent to <strong>${esc(pending.email)}</strong>.</p>
    <p class="email-note">Use the latest code requested here. Enter it in this tab within 10 minutes.</p>
    <label class="field">Email code<input class="email-code" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{8}" minlength="8" maxlength="8" required placeholder="00000000"></label>
    ${warning}
    <button class="button full" type="submit">${claimLabel}</button>
    <button class="text-link" type="button" id="email-restart">Change email or get a new code</button>
  </form>`:`<form class="email-form" id="email-start">
    <p>Existing members can find their email under <strong>Your account</strong> in <a class="text-link" href="https://ondisplay.app/" target="_blank" rel="noopener noreferrer">on display. ↗</a></p>
    <p class="email-note">Your X, Google or Apple login may use a different email. Request the code here.</p>
    <label class="field">Email address<input name="email" type="email" autocomplete="email" autocapitalize="none" spellcheck="false" maxlength="254" required placeholder="you@example.com"></label>
    ${warning}
    <button class="button full" type="submit">Send my sign-in code ↗</button>
    <small>New here? Verification creates an on display. account without subscribing you to marketing.</small>
  </form>`;
  if(campaign?.winnerContact&&!progress?.member)target.querySelector('form').insertAdjacentHTML('beforeend','<small>You can choose your verified email for prize contact when you join.</small>');
  target.insertAdjacentHTML('beforeend',action?'<button class="text-link account-back" id="email-back">Back to giveaway</button>':'<button class="text-link account-back" id="email-back">All sign-in options</button>');
  $('#email-back').onclick=action?()=>dialog.close():showAccount;
  const form=$('form',target),input=$('input',form),feedback=$('#email-feedback');
  const submit=$('button[type=submit]',form),restart=$('#email-restart');
  function clearFeedback(){
    feedback.hidden=true;
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
  }
  input.addEventListener('input',clearFeedback);
  async function run(button,work){
    if(form.getAttribute('aria-busy')==='true')return;
    form.setAttribute('aria-busy','true');
    clearFeedback();
    const others=[submit,restart,$('#email-back')].filter(el=>el&&el!==button);
    for(const el of others)el.disabled=true;
    input.readOnly=true;
    try{
      await busy(button,async()=>{
        try{await work();}
        catch(error){
          if(!form.isConnected||!dialog.open)throw error;
          feedback.textContent=error.message;
          feedback.hidden=false;
          input.setAttribute('aria-describedby',feedback.id);
          if(['INVALID_EMAIL','INVALID_CODE','EMAIL_ADDRESS'].includes(error.code)){
            input.setAttribute('aria-invalid','true');input.focus();input.select();
          }
          feedback.scrollIntoView({block:'nearest'});
        }
      });
    }finally{
      form.removeAttribute('aria-busy');
      input.readOnly=false;
      for(const el of others)el.disabled=false;
    }
  }
  form.onsubmit=e=>{
    e.preventDefault();
    run(submit,async()=>{
      if(!pending.pending){
        const next=await api('/email/start',{method:'POST',data:{email:input.value}});
        if(dialog.open&&form.isConnected)showEmail(next,action);
        return;
      }
      await api('/email/verify',{method:'POST',data:{code:input.value,prizeCampaign:campaign?.winnerContact&&!progress?.member?slug:undefined}});
      if(form.isConnected)dialog.close();
      me=await api('/me');accountLabel();
      let result,claimError;
      if(action&&user&&me.user?.id===user&&me.accounts?.some(a=>a.provider==='email')&&campaign?.slug===slug){
        try{result=await api(`/campaigns/${slug}/actions/${action.id}/claim`,{method:'POST',data:{}});}
        catch(error){claimError=error;}
      }
      if(campaign){
        await loadDetail();
        if(!progress?.member)focusJoin();
        else{
          const step=campaign.actions.find(a=>a.mode==='account');
          if(step){
            const row=$('[data-expand="'+step.id+'"]');
            if(!currentEntry(step)&&row?.getAttribute('aria-expanded')==='false')row.click();
            row?.scrollIntoView({block:'nearest'});
          }
        }
      }
      if(claimError)throw new Error('Email verified. '+claimError.message);
      toast(result?.points?`Email verified. ${fmt(result.points)} ${result.points===1?'entry':'entries'} added.`:'Email verified. Your account is linked.');
    });
  };
  if(restart)restart.onclick=()=>run(restart,async()=>{
    const wait=Math.ceil((pending.retryAt-Date.now())/1000);
    if(wait>0)throw new Error(`Wait ${wait} ${wait===1?'second':'seconds'} before requesting a new code.`);
    await api('/email/cancel',{method:'POST',data:{}});
    if(form.isConnected&&dialog.open)showEmail(undefined,action);
  });
  dialog.scrollTop=0;input.focus({preventScroll:true});
}

async function connect(provider,button){return busy(button,async()=>{
  if(demo){toast('Social sign-in is disabled in this example.');return;}
  if(!config?.providers[provider]?.configured)throw new Error('This social connection is not configured yet.');
  if(provider==='x'&&!config.providers.x.oauth){
    const challenge=await api('/x/challenge',{method:'POST',data:{}});
    $('#account-content').innerHTML=`<p>Prove this X account belongs to you with a temporary verification post. We read the author and exact code directly from X. You can remove the post after verification.</p><p class="notice monospace">${esc(challenge.text)}</p><div class="button-group"><button class="button light" id="copy-x-code">Copy text</button><a class="button" href="https://x.com/intent/post?text=${encodeURIComponent(challenge.text)}" target="_blank" rel="noopener noreferrer">Write the post on X ↗</a></div><p class="status-message">Nothing is posted automatically. This code expires in 15 minutes.</p><form id="x-proof-form"><label class="field">Paste your verification post URL<input type="url" name="url" required placeholder="https://x.com/yourname/status/…"></label><button class="button full" type="submit">Verify my X account</button></form>`;
    $('#copy-x-code').onclick=e=>busy(e.currentTarget,async()=>{await navigator.clipboard.writeText(challenge.text);toast('Verification text copied.');});
    $('#x-proof-form').onsubmit=e=>{e.preventDefault();busy(e.submitter,async()=>{await api('/x/verify',{method:'POST',data:{id:challenge.id,url:e.target.elements.url.value}});me=await api('/me');accountLabel();$('#account-dialog').close();if(campaign)await loadDetail();toast('Your X identity is verified. You can now check supported X actions.');});};
    if(!$('#account-dialog').open)$('#account-dialog').showModal();return;
  }
  if(campaign)try{
    const block=button.closest('[data-action-body]')||$('[data-action-body]:not([hidden])');
    const key='campaign-return:'+campaign.id;
    if(block)sessionStorage.setItem(key,JSON.stringify(actionContext(block)));
    else sessionStorage.removeItem(key);
  }catch{}
  const {url}=await api(`/oauth/${provider}/start`,{method:'POST',data:{returnTo:location.pathname}});location.assign(url);
});}
document.querySelectorAll('dialog .dialog-close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('#account-button').onclick=showAccount;
function getRef(slug){try{return sessionStorage.getItem('campaign-ref:'+slug)||'';}catch{return '';}}
async function boot(){
  if(/^\/campaigns\/admin\/?$/.test(location.pathname)){await (await import('./studio.js')).startStudio();return;}
  const ref=new URLSearchParams(location.search).get('ref');const slug=location.pathname.split('/')[2];if(ref&&slug&&/^[a-zA-Z0-9_-]{10,30}$/.test(ref))try{sessionStorage.setItem('campaign-ref:'+slug,ref);}catch{}
  [config,me]=await Promise.all([api('/config'),api('/me')]);accountLabel();
  if(['/campaigns','/campaigns/'].includes(location.pathname))await landing();else await loadDetail();
  const unsubscribe=new URLSearchParams(location.hash.slice(1)).get('unsubscribe');if(unsubscribe&&/^[\w-]{43}$/.test(unsubscribe))showUnsubscribe(unsubscribe);
  const connection=new URLSearchParams(location.search).get('connection');
  if(connection){
    if(connection==='success'&&me.authenticated&&!progress?.member&&$('#join-campaign'))focusJoin();
    else toast(connection==='success'?'Your account is connected.':'Sign-in was cancelled.');
    history.replaceState(null,'',location.pathname);
  }
}
boot().catch(e=>{app.innerHTML=`<div class="page"><div class="empty"><div><p class="eyebrow">CAMPAIGNS</p><h2>A moment, please.</h2><p>${esc(e.message)}</p></div><button class="button" id="retry">Try again ↻</button></div></div>`;$('#retry').onclick=()=>location.reload();});
