import {$,esc,fmt,date,toast,api,badge,download,busy,sample,prizeStrip,thresholdPanel} from './campaigns.js';
let key='',config,campaigns=[],selected=null,tab='build',dirty=false,filter='pending',entryOffset=0;
const app=$('#app'),aapi=(path,options={})=>api('/admin'+path,{...options,key});
const field=(label,name,value='',type='text',wide=false,help='')=>`<label class="field ${wide?'wide':''}">${esc(label)}${type==='textarea'?`<textarea name="${name}" rows="${name==='rules'?7:3}">${esc(value)}</textarea>`:`<input name="${name}" type="${type}" value="${esc(value)}" ${type==='number'?'min="1" max="1000"':''}>`}${help?`<small>${esc(help)}</small>`:''}</label>`;
const select=(label,name,value,options,wide=false)=>`<label class="field ${wide?'wide':''}">${esc(label)}<select name="${name}">${options.map(([v,t])=>`<option value="${esc(v)}" ${v===value?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`;
const toInput=v=>{const d=new Date(v);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);};
function template(type='house'){
  const c=structuredClone(sample),start=new Date();start.setMinutes(start.getMinutes()+60);const end=new Date(start.getTime()+14*86400000);
  Object.assign(c,{id:null,slug:'new-house-campaign',title:'New giveaway',description:'Choose how to take part. Each approved point adds one entry to the draw.',startsAt:start.toISOString(),endsAt:end.toISOString(),revision:0,commitment:null,status:'draft',stats:{entrants:0,points:0,pending:0},rules:'Draft — replace this with the final campaign rules before publishing.\n\nParticipation is free. No purchase is necessary. Each approved point counts as one entry. Only actions completed during the entry window qualify. Duplicate, automated and fraudulent submissions may be rejected.\n\nExplain the exact prizes and their value, eligibility, delivery, draw date, winner contact method and claim deadline here. Specify any exclusions and provide an organizer contact.\n\nThis promotion is organized by BULLENCIAGA and is not sponsored, endorsed or administered by the social platforms used.',eligibility:'Draft — specify age, eligible countries and any exclusions.',privacy:'Draft — explain who administers the campaign, how to contact them and how long records are retained.\n\nWe record your account identity, optional prize contact, submitted evidence and entry history to verify participation and administer the draw. Connected social tokens stay on the server. Anonymous entrant IDs and points appear in the draw proof. Social sign-in does not consent to marketing.'});

  if(config.providers.x.oauth){
    const follow=c.actions.find(a=>a.type==='x_follow');
    Object.assign(follow,{mode:'api',targetId:'2118971614633037824',instructions:'Follow @bullenciagahq, connect X and check your follow.'});
  }
  if(type==='creative'){c.title='Show the House something.';c.actions=[{id:'submission',type:'creative',mode:'review',label:'Your interpretation of the House',instructions:'Share a link to your original submission. Explain what you made and where we can see it.',target:'',targetId:'',points:10,frequency:'once'},...c.actions.slice(0,1)];}
  if(type==='blank'){c.title='A new campaign.';c.actions=c.actions.slice(0,1);c.referral.enabled=false;}
  return c;
}
export async function startStudio(){
  $('#account-button').hidden=true;
  app.innerHTML=`<section class="studio-unlock"><p class="eyebrow">BULLENCIAGA / OWNER STUDIO</p><h1>Campaign studio</h1><p>Enter your House control key to manage giveaways, review claims and run a draw.</p><form id="unlock"><label class="field">Control key<input type="password" name="key" autocomplete="off" required minlength="16" maxlength="512" spellcheck="false"></label><button class="button full" type="submit">Open the studio ↗</button></form><p class="status-message">The key stays in this tab’s memory. It is cleared when you lock or close the studio.</p><a class="text-link" href="/campaigns/preview">View the public experience first ↗</a></section>`;
  $('#unlock').onsubmit=e=>{e.preventDefault();busy(e.submitter,async()=>{key=e.target.elements.key.value.trim();try{config=await aapi('/config');await refresh();$('#account-button').hidden=false;$('#account-button').textContent='Lock studio';$('#account-button').onclick=()=>{if(dirty&&!confirm('Discard unsaved edits and lock the studio?'))return;dirty=false;key='';location.reload();};}catch(error){key='';throw error;}});};
}
async function refresh(id=selected?.id){campaigns=(await aapi('/campaigns')).campaigns;selected=campaigns.find(c=>c.id===id)||null;render();}
function sidebar(){return `<aside class="studio-side"><p class="eyebrow">YOUR CAMPAIGNS</p><button class="button" id="new-campaign">New campaign <span>+</span></button>${campaigns.map(c=>`<button class="side-campaign ${c.id===selected?.id?'selected':''}" data-select="${esc(c.id)}"><strong>${esc(c.title)}</strong><small>${esc(c.status)} · ${fmt(c.window?.qualified??c.stats.entrants)} ${c.window?'qualified':'entrants'}${c.stats.pending?' · '+fmt(c.stats.pending)+' pending':''}</small></button>`).join('')}</aside>`;}
function render(){
  const c=selected;
  app.innerHTML=`<div class="studio-shell">${sidebar()}<section class="studio-main">${!c?`<div class="studio-title"><div><p class="eyebrow">GIVEAWAYS</p><h1>Campaign studio</h1></div></div><div class="notice">Choose a saved campaign or start from a template. Drafts stay private until you publish.</div><div class="section-top"><h2>New campaign</h2></div><div class="campaign-grid">${[['house','Community giveaway','Social actions, a free entry, and qualified referrals.'],['creative','The creative brief','Collect original work and review each submission.'],['blank','A blank page','Build your own combination of actions and prizes.']].map(([id,title,desc])=>`<div class="campaign-tile"><div class="tile-copy"><span class="badge">Template</span><h3>${title}</h3><p>${desc}</p><button class="button light" data-template="${id}">Use this template ↗</button></div></div>`).join('')}</div><div class="section-top"><h2>Connections</h2></div>${connectionMarkup()}`:`<div class="studio-title"><div><p class="eyebrow">${c.id?'CAMPAIGN STUDIO':'NEW CAMPAIGN'} / ${esc(c.status)}</p><h1>${esc(c.title)}</h1></div><div class="button-group">${c.status==='draft'&&tab==='build'?'<button class="button light" id="draft-preview">Preview draft</button>':c.status!=='draft'?`<a class="button light" href="/campaigns/${esc(c.slug)}" target="_blank" rel="noopener">Open page ↗</a>`:''}${c.id?`<button class="button light" id="duplicate">Duplicate</button>`:''}</div></div><nav class="tabs" aria-label="Campaign tools">${['build','entries','qualified','draw','connections','audit'].map(t=>`<button data-tab="${t}" class="${tab===t?'active':''}" ${!c.id&&!['build','connections'].includes(t)?'disabled':''}>${{build:'Campaign builder',entries:'Entry review',qualified:'Qualified',draw:'Draw & proof',connections:'Connections',audit:'Activity'}[t]}</button>`).join('')}</nav><div id="studio-pane"></div>`}</section></div>`;
  $('#new-campaign').onclick=()=>newCampaign('house');document.querySelectorAll('[data-template]').forEach(b=>b.onclick=()=>newCampaign(b.dataset.template));
  document.querySelectorAll('[data-select]').forEach(b=>b.onclick=()=>{if(dirty&&!confirm('Discard unsaved edits?'))return;entryOffset=0;filter='pending';selected=campaigns.find(c=>c.id===b.dataset.select);dirty=false;tab='build';render();});
  document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{if(dirty&&!confirm('Discard unsaved edits?'))return;dirty=false;tab=b.dataset.tab;render();});
  $('#duplicate')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{if(dirty)throw new Error('Save your changes before duplicating.');const slug=prompt('New campaign link (lowercase, hyphens):',c.slug+'-copy');if(!slug)return;const next=await aapi(`/campaigns/${c.id}/duplicate`,{method:'POST',data:{slug}});tab='build';await refresh(next.id);toast('Duplicated as a new draft. Adjust dates and prizes before publishing.');}));
  if(c)renderPane().catch(e=>toast(e.message,true));else bindConnections();
}
function newCampaign(kind){if(dirty&&!confirm('Discard unsaved edits?'))return;selected=template(kind);dirty=false;tab='build';render();}
async function renderPane(){if(tab==='build')renderBuilder();if(tab==='connections'){$('#studio-pane').innerHTML=connectionMarkup();bindConnections();}if(tab==='entries')await renderEntries();if(tab==='qualified')await renderQualified();if(tab==='audit')await renderAudit();if(tab==='draw')renderDraw();}
function connectionMarkup(){return `<div class="connection-card"><h3>@bullenciagahq <span class="badge" id="hq-status">House account</span></h3><p>Confirm the House profile through X. Each test uses one API lookup. Entrants connect their own X account to check follows, reposts and likes. Quotes and replies are checked on request. Entrants can paste a link if X search misses them.</p><button class="button light" id="check-hq">Test X access</button></div><div class="connection-card"><h3>BULLENBOT membership <span class="badge" id="bot-status">Check available</span></h3><p>Use “BULLENBOT · automatic” for the House Telegram group. Entrants get a one-time campaign code from the bot and return here for a membership check. The separate Telegram login below is optional.</p><button class="button light" id="check-bot">Test bot access</button></div><div class="connection-card"><h3>Answers & secret codes ${badge('ready')}</h3><p>Set accepted answers in the builder. Exact matching ignores capitalization and extra spaces. Answers stay private, attempts are limited, and entries are awarded immediately after a match. Use organizer review for open-ended responses.</p></div><div class="connection-card"><h3>Confirmed House newsletter ${badge(config.email?.newsletter?'ready':'setup needed')}</h3><p>Entrants explicitly opt in, then confirm an eight-digit email code. Sign-in alone never counts. Confirmed addresses are encrypted, stored with consent wording and available for export. This creates the House subscriber list; it does not send marketing campaigns or sync another mailing service.</p><p>Export only when preparing a mailing. Each row includes an unsubscribe link; refresh the export immediately before sending so withdrawn subscriptions stay excluded. Previously earned giveaway entries remain after unsubscribe.</p><button class="button light" id="export-newsletter">Export confirmed subscribers ↗</button></div><div class="connection-card"><h3>Email sign-in ${badge(config.email?.configured?'ready':'setup needed')}</h3><p>Eight-digit codes use the existing on display. account service. Campaign records stay here. Email sign-in does not subscribe entrants to marketing.</p></div><div class="connection-card"><h3>Wallet identity ${badge('ready')}</h3><p>A one-use Solana message signature. No payment or transaction is required.</p></div>${[['x','X','Follow, repost, like, reply and quote checks. The connected developer app needs API access and available quota.'],['discord','Discord','Verify server membership after sign-in. Members still waiting for screening do not qualify.'],['telegram','Other Telegram groups','Signed Telegram login plus a live membership check. The bot must be an administrator of the target group or channel.']].map(([id,name,desc])=>`<div class="connection-card"><h3>${name} ${badge(config.providers[id]?.configured?'credentials configured':'setup needed')}</h3><p>${desc}</p><p>${id==='telegram'?'Register the site origin and this callback in BotFather → your bot → Login Widget. Use the Login Client ID and Client Secret, plus the existing bot token; do not reset the bot token or change its webhook.':'Register this exact callback in the developer portal:'}</p><code>${esc(config.providers[id]?.callback)}</code><p>${config.providers[id]?.configured?'A successful participant sign-in and permission check are still required.':id==='telegram'?'Required server settings: CAMPAIGNS_TELEGRAM_CLIENT_ID, CAMPAIGNS_TELEGRAM_CLIENT_SECRET and CAMPAIGNS_TELEGRAM_BOT_TOKEN.':'Choose organizer review until the app connection is configured.'}</p>${id==='x'&&!config.providers.x.oauth?'<p>Public X identity proof supports follows, reposts, replies and quotes. Private likes require OAuth user access.</p>':''}</div>`).join('')}<div class="connection-card"><h3>Instagram comments ${badge(config.providers.instagram?.configured?'credentials configured':'setup needed')}</h3><p>For posts owned by the connected professional account. Each entrant adds a personal code to a fresh comment; the check verifies the author, post and timestamp. Missing author identity, permissions or incomplete responses award no points.</p><p>Required server settings: CAMPAIGNS_INSTAGRAM_ACCESS_TOKEN and CAMPAIGNS_INSTAGRAM_ACCOUNT_ID. The token needs comment-management access. CAMPAIGNS_INSTAGRAM_LOGIN selects facebook (default) or instagram; CAMPAIGNS_INSTAGRAM_GRAPH_VERSION defaults to v25.0. Enter the numeric media ID and matching post URL in the builder.</p></div><div class="connection-card"><h3>Actions that still need review ${badge('manual')}</h3><p>Instagram follows, likes and story shares; TikTok, Facebook, creative submissions and other open-ended tasks. Only use actions allowed by the platform. YouTube prohibits incentivized engagement through its API.</p><p>A visit records an outbound link click only, not a follow, watch, subscription or purchase.</p></div>`;}
function bindConnections(){
  $('#check-hq')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{
    $('#hq-status').textContent='Checking';
    try{await aapi('/x-check',{method:'POST',data:{}});$('#hq-status').textContent='HQ profile confirmed';}catch(err){$('#hq-status').textContent='Unavailable';throw err;}
  }));
  $('#check-bot')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{
    $('#bot-status').textContent='Checking';
    try{await aapi('/telegram-check');$('#bot-status').textContent='Admin access confirmed';}catch(err){$('#bot-status').textContent='Unavailable';throw err;}
  }));
  $('#export-newsletter')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{
    let after='',rows=[];do{const page=await aapi('/newsletter/export?after='+encodeURIComponent(after));rows.push(...page.subscribers);after=page.next;}while(after);
    const columns=['email','confirmedAt','unsubscribeURL','consents'],cell=v=>{const t=String(v??'');return '"'+(/^[\s]*[=+\-@\t\r]/.test(t)?"'"+t:t).replaceAll('"','""')+'"';};
    download('house-confirmed-newsletter.csv',[columns.map(cell).join(','),...rows.map(r=>columns.map(k=>cell(k==='consents'?JSON.stringify(r[k]):r[k])).join(','))].join('\r\n'),'text/csv;charset=utf-8');toast(`Exported ${rows.length} active confirmed subscriptions.`);
  }));
}
function prizeMarkup(p){return `<div class="editor-prize"><div class="fields">${field('Prize name','prize-name',p.name)}${field('Quantity','prize-quantity',p.quantity,'number')}${field('Prize & delivery details','prize-description',p.description,'textarea',true)}</div><button type="button" class="quiet remove-prize">Remove prize</button></div>`;}
function actionMarkup(a){const spec=config.actions[a.type];return `<div class="editor-action" data-id="${esc(a.id)}"><div class="editor-action-top"><button type="button" class="quiet action-toggle" aria-expanded="false"><strong>${esc(a.label||spec.label)}</strong><small></small></button><div><button type="button" class="quiet move-up" aria-label="Move action up">↑</button><button type="button" class="quiet move-down" aria-label="Move action down">↓</button><button type="button" class="quiet remove-action">Remove</button></div></div><div class="fields" hidden>${select('Action','type',a.type,Object.entries(config.actions).map(([id,s])=>[id,s.label]))}${select('Verification','mode',a.mode,spec.modes.map(m=>[m,{launch:'Shared launch post',bot:'BULLENBOT · automatic',api:'Platform API check',review:'Organizer reviews evidence',visit:'Outbound visit only',account:'Verified on display. email',automatic:'Free entry',answer:'Automatic answer / code check',confirmation:'Email confirmation & consent'}[m]]))}${field('Action title','label',a.label,'text',true)}${field('Points / entries','points',a.points,'number')}${select('Frequency','frequency',a.frequency,[['once','Once per entrant'],['daily','Daily (campaign time zone)']])}${field('Target link','target',a.target||'','url',true)}${field('Numeric account / post / server / chat ID','targetId',a.targetId||'','text',true,'Required for platform API checks only. For X posts, paste the post link above to fill this automatically. Telegram chat IDs can be negative; Instagram needs its API media ID.')}${field('Accepted answers (one per line)','answers',(a.answers||[]).join('\n'),'textarea',true,'Private: never sent to entrants. Matching ignores capitalization and extra spaces.')}${field('Newsletter consent wording','consentText',a.consentText||'I would like to receive BULLENCIAGA House news and offers by email. I can unsubscribe at any time.','textarea',true,'Shown beside an unchecked consent box, then saved with the email confirmation.')}${field('Instructions for entrants','instructions',a.instructions||'','textarea',true)}</div></div>`;}
const launchLabels={x_like:'Like',x_repost:'Repost',x_quote:'Quote',x_reply:'Reply'};
const campaignLink='https://bullenciaga.com/campaigns/herd';
const launchCopy=`the dress code is black tie.
two of them showed up shirtless.

we’re giving away three HERD NFTs to three different people.

#349, #759 or #445. who are you taking home?

free entry ↓
${campaignLink}`;

function launchPanel(c){
  const actions=c.actions.filter(a=>a.mode==='launch');
  const bound=c.actions.find(a=>a.launchAt);
  if(!c.id||(!actions.length&&c.slug!=='herd')||c.status==='closed')return '';
  const draft=c.status==='draft',herd=c.slug==='herd';
  const share=herd?`<div class="launch-share"><img width="1600" height="800" src="/assets/giveaways/guest-pass/take-a-bull-home-v1.jpg" alt="Large X link preview with the three HERD collectibles">
    <div><h3>Share the giveaway</h3><a class="text-link" href="${campaignLink}" rel="noopener" target="_blank">bullenciaga.com/campaigns/herd ↗</a>
    <p>Copy the caption into a text post on X. Leave the link in it and skip uploading a photo so the image can open the giveaway.</p>
    <div class="button-group"><button type="button" class="button light" id="copy-launch">Copy caption</button><button type="button" class="button light" id="copy-link">Copy link</button></div>
    <details><summary>Read caption</summary><p class="pre-line">${esc(launchCopy)}</p></details></div></div>`:'';
  if(!actions.length)return `<section class="launch-panel">${share}${bound?`<a class="text-link" href="${esc(bound.target)}" target="_blank" rel="noopener noreferrer">Open linked post ↗</a>`:''}</section>`;
  const span=(Date.parse(c.endsAt)-Date.parse(c.startsAt))/86400000;
  return `<section class="launch-panel">${share}
    <form id="launch-actions">
      <h3>Link the launch post</h3>
      <p>Paste the original @bullenciagahq post once. We check the author and link all ${actions.length} activities together.</p>
      <div class="launch-values">${actions.map(a=>`<span>${launchLabels[a.type]} <b>+${a.points}</b></span>`).join('')}</div>
      <label class="field">Post URL<input id="launch-url" type="url" autocomplete="off" placeholder="https://x.com/bullenciagahq/status/…" maxlength="1200"></label>
      ${draft?`<label class="check-label"><input id="start-now" type="checkbox" ${herd?'checked':''}><span>Open when I publish and run for ${Number(span.toFixed(2))} days. Uncheck to use the saved dates instead.</span></label>`:''}
      <p>${draft?'Without the URL, those steps will wait until you link the post.':'This is a one-time link. Existing entries and point values stay unchanged.'} Review platform rules before launch.</p>
      <button class="button" type="submit">${draft?'Link post and publish':'Link post'}</button>
    </form>
  </section>`;
}
function bindLaunch(c){
  for(const [id,value] of [['copy-link',campaignLink],['copy-launch',launchCopy]]){
    $('#'+id)?.addEventListener('click',e=>busy(e.currentTarget,async()=>{
      try{await navigator.clipboard.writeText(value);toast(id==='copy-link'?'Link copied.':'Caption and link copied.');}
      catch{prompt('Copy this text',value);}
    }));
  }
  const input=$('#launch-url');
  if(!input)return;
  const storageKey='house-post:'+c.id;
  try{input.value=sessionStorage.getItem(storageKey)||'';}catch{}
  input.oninput=()=>{try{sessionStorage.setItem(storageKey,input.value);}catch{}};
  $('#launch-actions').onsubmit=e=>{
    e.preventDefault();
    if(dirty)return toast('Save campaign edits first.',true);
    if(!input.value.trim()){input.focus();return toast('Paste the original X post URL.',true);}
    if(c.status==='draft'){
      const publish=$('#set-live');
      if(!publish||publish.disabled)return toast('Review the publishing checklist first.',true);
      publish.click();return;
    }
    busy(e.submitter,async()=>{
      const target=input.value.trim();
      if(!confirm('Link all waiting actions to this post? This cannot be undone.\n\n'+target))return;
      await aapi('/campaigns/'+c.id+'/launch-post',{method:'POST',data:{target,revision:c.revision}});
      try{sessionStorage.removeItem(storageKey);}catch{}
      await refresh(c.id);toast('Launch post linked.');
    });
  };
}

function bonusForm(c){
  if(!c.commitment||c.status==='closed'||c.draw||(c.window?c.window.phase==='closed':Date.parse(c.endsAt)<=Date.now()))return '';
  return `<details class="post-bonus">
    <summary>Add X post <span>Repost, quote, reply or like</span></summary>
    <form id="post-bonus">
      <label class="field">Original @bullenciagahq post<input type="url" required name="target" autocomplete="off" placeholder="https://x.com/bullenciagahq/status/…" maxlength="1200"></label>
      <div class="fields">
        ${select('Activity','type','x_repost',[['x_repost','Repost'],['x_quote','Quote'],['x_reply','Reply'],['x_like','Like']])}
        ${field('Points','points',2,'number')}
      </div>
      <p>Each person can claim this bonus once. Everyone can see it after saving. Existing points stay as they are. Check X’s promotion and developer rules before adding a reward.</p>
      <button type="submit" class="button">Add to campaign</button>
    </form>
  </details>`;
}
function bindBonus(c){
  const form=$('#post-bonus');if(!form)return;
  form.onsubmit=e=>{
    e.preventDefault();
    if(dirty){toast('Save your other changes before adding a post.',true);return;}
    const type=form.elements.type.value,points=Number(form.elements.points.value),target=form.elements.target.value.trim();
    if(!Number.isInteger(points)||points<1||points>1000)return toast('Choose 1 to 1,000 whole points.',true);
    if(!confirm(`Add “${form.elements.type.selectedOptions[0].textContent}” for ${points} points to ${c.title}? This bonus will be locked once added.\n\n${target}`))return;
    busy(e.submitter,async()=>{
      await aapi('/campaigns/'+c.id+'/post',{method:'POST',data:{type,points,target,revision:c.revision}});
      await refresh(c.id);toast('Bonus added. The original entries are unchanged.');
    });
  };
}

function renderBuilder(){const c=selected;
  $('#studio-pane').innerHTML=`${c.window?thresholdPanel(c):''}${launchPanel(c)}${bonusForm(c)}${c.commitment?'<div class="notice">You can edit the title, introduction and cover. Published actions, terms, dates and prizes are locked. Use Add X post for a new optional bonus before closing.</div>':''}<form id="campaign-form"><nav class="sections" aria-label="Builder sections"></nav><div class="editor-layout"><div><section class="form-section"><h3>Details</h3><div class="fields">${field('Campaign title','title',c.title,'text',true)}${field('Campaign link','slug',c.slug,'text',true,'bullenciaga.com/campaigns/your-link')}${field('Introduction','description',c.description,'textarea',true)}${field('Cover image URL','cover',c.cover,'text',true,'Use a House asset path or a public HTTPS image URL.')}</div></section><section class="form-section"><h3>Schedule</h3><p class="subtitle">Date fields use your device time: ${esc(Intl.DateTimeFormat().resolvedOptions().timeZone)}. The minimum below can extend this deadline.</p><div class="fields">${field('Opens','startsAt',toInput(c.startsAt),'datetime-local')}${field('Scheduled deadline','endsAt',toInput(c.endsAt),'datetime-local')}${field('Daily reset time zone','timeZone',c.timeZone,'text',true,'For example, Europe/Warsaw or America/New_York.')}</div>${minControls(c)}</section><section class="form-section"><h3>Prizes</h3><div id="prizes">${c.prizes.map(prizeMarkup).join('')}</div><button type="button" class="button light" id="add-prize">Add prize +</button><label class="check-label"><input name="allowRepeatWinners" type="checkbox" ${c.allowRepeatWinners?'checked':''}><span>Allow an entrant to win more than one prize</span></label></section><section class="form-section"><h3>Entry actions</h3><p class="subtitle">Each approved point is one entry. Keep the action and its evidence requirements specific.</p><div id="actions">${c.actions.map(actionMarkup).join('')}</div><div class="button-group"><button type="button" class="button light" id="add-action">Add action +</button><button type="button" class="button light" id="add-like">Add X post like</button></div><p class="status-message">Check each platform’s promotion rules before awarding social points. X API policy restricts rewards for follows and likes.</p></section><section class="form-section"><h3>Referrals</h3><label class="check-label"><input type="checkbox" name="referralEnabled" ${c.referral.enabled?'checked':''}><span>Reward qualified referrals</span></label><div class="fields">${field('Points per qualifying friend','referralPoints',c.referral.points,'number')}${field('Maximum rewarded friends','referralCap',c.referral.cap,'number')}</div><p class="status-message">A friend must complete an API-verified or organizer-approved action. Free entries and visits do not trigger the bonus. Revoking qualification removes its referral reward.</p></section><section class="form-section"><h3>Rules &amp; privacy</h3><div class="fields">${field('Eligibility','eligibility',c.eligibility,'textarea',true)}${field('Official campaign rules','rules',c.rules,'textarea',true)}${field('Privacy & retention notice','privacy',c.privacy,'textarea',true)}</div></section><div class="sticky-save"><button type="submit" class="button">${c.id?'Save changes':'Save draft'} ↗</button>${c.id&&!['closed'].includes(c.status)?`<button type="button" class="button acid" id="set-live" aria-describedby="ready-list">${c.status==='draft'?'Publish campaign':c.status==='paused'?'Resume entries':'Pause entries'}</button>`:''}<small id="save-note">${c.id?'Saved revision '+c.revision:'Drafts remain private until published.'}</small></div></div><aside class="mini-preview"><div id="preview-art" hidden></div><img id="preview-image" src="${esc(c.cover)}" alt="Campaign cover preview"><div class="tile-copy"><span class="badge">${esc(c.status)}</span><h3 id="preview-title">${esc(c.title)}</h3><p id="preview-description">${esc(c.description)}</p><div id="ready-list"></div></div></aside></div></form>`;
  if(c.postPolicy)$('#studio-pane').insertAdjacentHTML('afterbegin','<p class="test-notice">Current X check · Replies and quotes require #bullenciaga and written text. The locked fields below preserve the original wording. Approved claims are unchanged.</p>');
  bindBonus(c);bindLaunch(c);
  const form=$('#campaign-form');
  const sections=[...form.querySelectorAll('.form-section')];
  sections.forEach((section,i)=>{
    const jump=document.createElement('button');jump.type='button';jump.className='quiet';jump.textContent=section.querySelector('h3').textContent;
    jump.onclick=()=>section.scrollIntoView({block:'start'});$('.sections').append(jump);
  });
  const preview=$('#draft-preview');
  if(preview)preview.onclick=()=>{
    try{
      const draft=readForm();
      const dlg=$('#rules-dialog'),body=$('#rules-content');
      body.innerHTML=`<p class="eyebrow">Private draft · unsaved changes included</p><h2>${esc(draft.title)}</h2><p>${esc(draft.description)}</p><p>${esc(date(draft.startsAt,draft.timeZone))} – ${esc(date(draft.endsAt,draft.timeZone))} · ${esc(draft.timeZone)}</p><h3>Prizes</h3>${prizeStrip(draft.prizes)}${draft.prizes.map(x=>`<p>${x.quantity} × ${esc(x.name)}<br>${esc(x.description)}</p>`).join('')}<h3>Ways to enter</h3>${draft.actions.map(a=>`<details class="proof-row"><summary>${esc(a.label)} · +${a.points}</summary><p>${esc(a.instructions)}</p></details>`).join('')}<h3>Eligibility</h3><p>${esc(draft.eligibility)}</p><h3>Rules</h3><p class="pre-line">${esc(draft.rules)}</p><h3>Privacy</h3><p class="pre-line">${esc(draft.privacy)}</p>`;
      dlg.showModal();
    }catch(error){toast(error.message,true);}
  };
  form.addEventListener('invalid',e=>{const row=e.target.closest('.editor-action');if(row)expand(row,true);},true);
  form.addEventListener('input',()=>{dirty=true;refreshSummary();$('#save-note').textContent='Unsaved changes';$('#preview-title').textContent=form.elements.title.value;$('#preview-description').textContent=form.elements.description.value;});
  form.elements.cover.addEventListener('change',()=>{const v=form.elements.cover.value;if(v.startsWith('/assets/')||v.startsWith('https://'))$('#preview-image').src=v;});
  function insertAction(a){
    $('#actions').insertAdjacentHTML('beforeend',actionMarkup(a));dirty=true;bindActionButtons();
    const row=$('#actions').lastElementChild;expand(row,true);refreshSummary();
    row.querySelector(a.type==='x_like'?'[name=target]':'[name=type]').focus();
  }
  $('#add-like').onclick=()=>insertAction({id:'like-'+crypto.randomUUID().slice(0,8),type:'x_like',label:'Like a post on X',instructions:config.providers.x.oauth?'Open the post, connect X and check your like.':'Submit your X handle and evidence for review.',frequency:'once',mode:config.providers.x.oauth?'api':'review',target:'',points:2});
  $('#add-action').onclick=()=>insertAction({id:'action-'+crypto.randomUUID().slice(0,8),type:'custom',mode:'review',label:'A new way to take part',instructions:'',target:'',points:5,frequency:'once'});
  $('#add-prize').onclick=()=>{$('#prizes').insertAdjacentHTML('beforeend',prizeMarkup({name:'New prize',description:'',quantity:1}));dirty=true;bindPrizeButtons();refreshSummary();};bindActionButtons();bindPrizeButtons();
  refreshSummary();
  $('#start-now')?.addEventListener('change',refreshSummary);
  if(c.commitment){for(const el of form.elements)if(el.name&&!['title','description','cover'].includes(el.name))el.disabled=true;for(const b of form.querySelectorAll('#add-action,#add-like,#add-prize,.remove-action,.remove-prize'))b.disabled=true;}
  form.onsubmit=e=>{e.preventDefault();busy(e.submitter,save);};
  $('#set-live')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{if(dirty)throw new Error('Save your changes before updating campaign status.');const status=c.status==='live'?'paused':'live';
    const data={status,revision:c.revision};
    if(c.status==='draft'){
      const input=$('#launch-url');
      if(input){
        data.launchURL=input.value.trim();
        data.startNow=$('#start-now').checked;
      }
      const timing=data.startNow?'Opens immediately for '+Number(((Date.parse(c.endsAt)-Date.parse(c.startsAt))/86400000).toFixed(2))+' days.':'Uses the saved entry dates.';
      const message=input?(data.launchURL?'Link the launch steps to '+data.launchURL:'No post attached. The launch steps will stay inactive until you link it.'):'';
      if(!confirm(['Publish '+c.title+'?',timing,c.minimumEntrants?'Minimum '+c.minimumEntrants+' eligible people. If short at the deadline, 24 hours follow qualification.':'',message,'Prizes, rules and point values will be locked.'].filter(Boolean).join('\n\n')))return;
    }
    await aapi(`/campaigns/${c.id}/status`,{method:'POST',data});
    if(data.launchURL)try{sessionStorage.removeItem('house-post:'+c.id);}catch{}
    await refresh(c.id);toast(status==='live'?'Campaign published. Entries follow its start and end dates.':'Campaign paused. Existing entries are preserved.');}));
}
function expand(row,show){
  row.querySelector('.fields').hidden=!show;
  row.querySelector('.action-toggle').setAttribute('aria-expanded',String(show));
}
function refreshSummary(){
  const form=$('#campaign-form');
  const items=[...form.querySelectorAll('.editor-action')],names=[...form.querySelectorAll('[name=prize-name]')];
  const issues=[];
  const min=Number(form.elements.minimumEntrants.value);
  if(!Number.isInteger(min)||min<0||min>100000)issues.push('Check the minimum');
  if(min&&!form.elements.allowRepeatWinners.checked&&min<[...form.querySelectorAll('[name=prize-quantity]')].reduce((n,x)=>n+Number(x.value),0))issues.push('Minimum must cover all winners');
  const preview=prizeStrip(names.map(el=>({name:el.value.trim()})),true);
  const artwork=$('#preview-art');
  if(artwork.dataset.current!==preview){artwork.dataset.current=preview;artwork.innerHTML=preview;}
  artwork.hidden=!preview;$('#preview-image').hidden=!!preview;
  if(!names.length||names.some(el=>!el.value.trim()||/^(choose the prize before launch|prize to be announced|prize pending|tba|tbd|new prize|your next house prize)$/i.test(el.value.trim())))issues.push('Add the final prize');
  const dates=['startsAt','endsAt'].map(n=>Date.parse(form.elements[n].value));
  if(!(dates[0]<dates[1]&&(dates[1]>Date.now()||$('#start-now')?.checked)))issues.push('Check the dates');
  if([['rules',40],['privacy',30],['eligibility',10]].some(([name,min])=>{const v=form.elements[name].value.trim();return v.length<min||/^draft\b/i.test(v);}))issues.push('Finish eligibility, rules and privacy');
  let pts=0,review=0;
  if(!items.length)issues.push('Add an entry action');
  items.forEach((row,i)=>{
    const val=k=>row.querySelector('[name="'+k+'"]').value;
    row.querySelector('.move-up').disabled=!!selected.commitment||i===0;
    row.querySelector('.move-down').disabled=!!selected.commitment||i===items.length-1;
    const points=Number(val('points')),mode=val('mode'),type=val('type'),provider=config.actions[type].provider;
    row.querySelector('.action-toggle strong').textContent=val('label')||config.actions[type].label;
    row.querySelector('.action-toggle small').textContent='+'+fmt(points)+(points===1?' point · ':' points · ')+row.querySelector('[name=mode]').selectedOptions[0].textContent;
    pts+=points;if(mode==='review')review++;
    if(!points||!val('label').trim()||(!row.querySelector('[name=target]').closest('label').hidden&&!['creative','custom','question'].includes(type)&&!val('target'))||(mode==='answer'&&!val('answers').trim())||(mode==='api'&&!val('targetId')))issues.push('Finish action '+(i+1));
    if((mode==='api'&&!config.providers[provider]?.configured)||(mode==='account'&&!config.email?.configured))issues.push('Check connection for action '+(i+1));
  });
  if(dirty)$('#save-note').textContent='Unsaved changes';
  $('#ready-list').innerHTML=`<p class="preview-note">${items.length} ${items.length===1?'action':'actions'} · ${fmt(pts)} base ${pts===1?'point':'points'}<br>Manual reviews · ${review}</p>${selected.commitment?'':`<strong>${issues.length?'Before publishing':'Ready for final review'}</strong><ul>${issues.map(msg=>'<li>'+esc(msg)+'</li>').join('')}</ul>`}`;
  if($('#set-live')&&selected.status==='draft')$('#set-live').disabled=dirty||issues.length>0;
}

function bindActionButtons(){document.querySelectorAll('.editor-action').forEach(row=>{
  const toggle=row.querySelector('.action-toggle');
  toggle.onclick=()=>expand(row,row.querySelector('.fields').hidden);
  const post=row.querySelector('[name=target]'),inputID=row.querySelector('[name=targetId]');
  const syncPost=()=>{
    const type=row.querySelector('[name=type]').value;
    if(type==='x_follow'&&/^https:\/\/(?:www\.)?(?:x|twitter)\.com\/bullenciagahq\/?(?:[?#].*)?$/i.test(post.value))inputID.value='2118971614633037824';
    else if(type==='x_follow'&&inputID.value==='2118971614633037824')inputID.value='';
    if(['x_like','x_reply','x_quote','x_repost'].includes(type)){
      inputID.value=post.value.match(/^https:\/\/(?:www\.)?(?:x|twitter)\.com\/(?:[A-Za-z0-9_]+|i\/web)\/status\/(\d{1,25})(?:[/?#]|$)/i)?.[1]||'';
    }
  };
  post.oninput=syncPost;
  function autoInstructions(){
    const m=row.querySelector('[name=mode]').value,t=row.querySelector('[name=type]').value;
    if(m==='launch'){post.value='';inputID.value='';}
    if(m==='bot')post.value='https://t.me/bullenciaga';
    const hints={x_follow:'Follow @bullenciagahq. Connect X, then check your follow.',x_like:'Like the post, connect X and check your like.',x_repost:'Repost the linked post, then connect X and check your repost.',x_quote:'Quote the original with your own comment and verify your quote.',x_reply:'Leave a direct reply on X, then return to verify it.',telegram:'Join the group. Get a code in a private chat with BULLENBOT and paste it here.'};
    if(m==='api'&&t==='x_follow'&&!post.value)post.value='https://x.com/bullenciagahq';
    if(m==='bot'||m==='launch'||(m==='api'&&t.startsWith('x_')))row.querySelector('[name=instructions]').value=hints[t];
    if(m==='review'&&(t.startsWith('x_')||t==='telegram'))row.querySelector('[name=instructions]').value='Submit your username and supporting evidence for organizer review.';
  }
  const modeVisibility=()=>{const mode=row.querySelector('[name=mode]').value,type=row.querySelector('[name=type]').value;row.querySelector('[name=targetId]').closest('label').hidden=mode!=='api';row.querySelector('[name=target]').closest('label').hidden=type==='free'||mode==='confirmation'||mode==='account'||mode==='launch'||mode==='bot';post.disabled=post.closest('label').hidden||!!selected.commitment;row.querySelector('[name=answers]').closest('label').hidden=mode!=='answer';row.querySelector('[name=consentText]').closest('label').hidden=mode!=='confirmation';const once=['account','answer','confirmation','launch'].includes(mode)||['telegram','discord_join','x_like','x_follow','x_repost','instagram_follow'].includes(type);row.querySelector('[name=frequency] option[value=daily]').disabled=once;if(once)row.querySelector('[name=frequency]').value='once';};
  row.querySelector('[name=mode]').onchange=()=>{autoInstructions();modeVisibility();syncPost();dirty=true;refreshSummary();};modeVisibility();
  row.querySelector('.remove-action').onclick=()=>{row.remove();dirty=true;refreshSummary();};
  function moveAction(up){
    const neighbour=up?row.previousElementSibling:row.nextElementSibling;
    if(selected.commitment||!neighbour)return;
    // Move the neighbour across this row so the active button stays in the document.
    if(up)row.after(neighbour);
    else row.before(neighbour);
    dirty=true;
    refreshSummary();
    const button=row.querySelector(up?'.move-up':'.move-down');
    if(button.disabled)toggle.focus({preventScroll:true});
    row.querySelector('.editor-action-top').scrollIntoView({block:'nearest'});
  }
  row.querySelector('.move-up').onclick=()=>moveAction(true);
  row.querySelector('.move-down').onclick=()=>moveAction(false);
  row.querySelector('[name=type]').onchange=e=>{const type=e.target.value,s=config.actions[type],mode=row.querySelector('[name=mode]');mode.innerHTML=s.modes.map(m=>`<option value="${m}">${{launch:'Shared launch post',bot:'BULLENBOT · automatic',api:'Platform API check',review:'Organizer reviews evidence',visit:'Outbound visit only',account:'Verified on display. email',automatic:'Free entry',answer:'Automatic answer / code check',confirmation:'Email confirmation & consent'}[m]}</option>`).join('');if(s.modes.includes('review')&&((s.provider&&!config.providers[s.provider]?.configured)||(type==='newsletter'&&!config.email?.newsletter)||(type==='x_like'&&!config.providers.x.oauth) || (type.startsWith('x_')&&!config.providers.x.oauth)))mode.value='review';if(type==='telegram')mode.value='bot';post.value='';inputID.value='';row.querySelector('[name=instructions]').value=type==='ondisplay'?'Confirm your email using on display. New and existing accounts qualify.':'';row.querySelector('[name=answers]').value='';row.querySelector('[name=label]').value=s.label;row.querySelector('.editor-action-top strong').textContent=s.label;autoInstructions();modeVisibility();syncPost();dirty=true;refreshSummary();};
});}
function bindPrizeButtons(){document.querySelectorAll('.remove-prize').forEach(b=>b.onclick=()=>{b.closest('.editor-prize').remove();dirty=true;refreshSummary();});}
function readForm(){const f=$('#campaign-form'),val=n=>f.elements[n].value;
  if(selected.commitment)return {...selected,title:val('title'),description:val('description'),cover:val('cover')};
  if(!val('startsAt')||!val('endsAt'))throw new Error('Choose the opening and closing dates.');
  const actions=[...f.querySelectorAll('.editor-action')].map(row=>{const v=n=>row.querySelector(`[name="${n}"]`).value;return {id:row.dataset.id,type:v('type'),mode:v('mode'),label:v('label'),points:Number(v('points')),frequency:v('frequency'),target:v('mode')==='launch'?'':v('target'),targetId:v('mode')==='api'?v('targetId'):'',instructions:v('instructions'),...(v('mode')==='answer'?{answers:v('answers').split('\n').map(x=>x.trim()).filter(Boolean)}:{}),...(v('mode')==='confirmation'?{consentText:v('consentText')}:{})};});
  const prizes=[...f.querySelectorAll('.editor-prize')].map(row=>({name:row.querySelector('[name=prize-name]').value,description:row.querySelector('[name=prize-description]').value,quantity:Number(row.querySelector('[name=prize-quantity]').value)}));
  return {...selected,minimumEntrants:Number(val('minimumEntrants')),winnerContact:f.elements.winnerContact.checked,title:val('title'),slug:val('slug'),description:val('description'),cover:val('cover'),startsAt:new Date(val('startsAt')).toISOString(),endsAt:new Date(val('endsAt')).toISOString(),timeZone:val('timeZone'),prizes,actions,allowRepeatWinners:f.elements.allowRepeatWinners.checked,referral:{enabled:f.elements.referralEnabled.checked,points:Number(val('referralPoints')),cap:Number(val('referralCap'))},eligibility:val('eligibility'),rules:val('rules'),privacy:val('privacy')};
}
async function save(){const c=selected,doc=readForm();const next=await aapi(c.id?`/campaigns/${c.id}`:'/campaigns',{method:c.id?'PUT':'POST',data:doc});dirty=false;await refresh(next.id);toast('Campaign saved.');}
async function renderQualified(offset=0){
  const c=selected,pane=$('#studio-pane');
  const result=await aapi(`/campaigns/${c.id}/qualified?offset=${offset}`);
  if(!pane.isConnected||selected!==c||tab!=='qualified')return;
  const personLabel=p=>/^[a-z0-9_]{1,15}$/i.test(p.handle||'')?'@'+p.handle:'Entrant '+p.user_id.slice(0,8);
  const rows=result.people.map((p,i)=>{
    const label=personLabel(p);
    const name=label.startsWith('@')?`<a target="_blank" rel="noopener noreferrer" href="https://x.com/${esc(label.slice(1))}">${esc(label)} ↗</a>`:esc(label);
    return `<tr><td>${fmt(offset+i+1)}</td><td>${name}</td><td>${fmt(p.points)}</td></tr>`;
  }).join('');
  pane.innerHTML=`<section class="qualified-list">
    <div class="section-top"><h2>Qualified entrants</h2><button class="button light" id="refresh-qualified">Refresh</button></div>
    <p>${fmt(result.total)} qualified${c.minimumEntrants?' of '+fmt(c.minimumEntrants)+' required':''} · ${fmt(result.points)} entries</p>
    ${result.testing?'<p class="test-notice">Test account · @BULLENCIAGAHQ is excluded from all public totals and the draw.</p>':''}
    ${rows?`<table><thead><tr><th scope="col">#</th><th scope="col">Entrant</th><th scope="col">Entries</th></tr></thead><tbody>${rows}</tbody></table>`:'<p>No one has earned an eligible entry yet.</p>'}
    <div class="button-group">
      ${offset?'<button class="button light" id="prev-qualified">Previous page</button>':''}
      ${result.nextOffset!==null?'<button class="button light" id="next-qualified">Next page</button>':''}
      ${rows?'<button class="button" id="qualified-csv">Export qualified CSV</button>':''}
    </div>
  </section>`;
  const load=(id,start)=>$(id,pane)?.addEventListener('click',event=>busy(event.currentTarget,()=>renderQualified(start)));
  load('#refresh-qualified',0);load('#prev-qualified',Math.max(0,offset-100));load('#next-qualified',result.nextOffset);
  $('#qualified-csv',pane)?.addEventListener('click',event=>busy(event.currentTarget,async()=>{
    const people=new Map();let start=0;
    do{
      const data=await aapi(`/campaigns/${c.id}/qualified?offset=${start}`);
      if(!pane.isConnected)return;
      if(data.total!==result.total||data.points!==result.points)throw new Error('Entries changed. Refresh the list before exporting.');
      for(const p of data.people)people.set(p.user_id,p);
      start=data.nextOffset;
    }while(start!==null);
    if(people.size!==result.total)throw new Error('Refresh the list before exporting.');
    const lines=[...people.values()].map(p=>[personLabel(p).replace(/^@/,''),p.points].join(','));
    download(c.slug+'-qualified.csv',['X username or entrant,Entries',...lines].join('\r\n'),'text/csv;charset=utf-8');
  }));
}

async function renderEntries(){const c=selected;const result=await aapi(`/campaigns/${c.id}/entries?status=${filter}&offset=${entryOffset}`);
  $('#studio-pane').innerHTML=`<div class="studio-metrics"><div class="metric"><strong>${fmt(result.window?.qualified??result.stats.entrants)}</strong><small>${result.window?'QUALIFIED PEOPLE':'ELIGIBLE ENTRANTS'}</small></div><div class="metric"><strong>${fmt(result.stats.points)}</strong><small>APPROVED ENTRIES</small></div><div class="metric"><strong>${fmt(result.stats.pending)}</strong><small>AWAITING REVIEW</small></div></div><div class="filters"><select id="entry-filter" aria-label="Filter entries">${['pending','approved','rejected','revoked','all'].map(x=>`<option ${filter===x?'selected':''}>${x}</option>`).join('')}</select><div class="button-group"><button class="button light" id="export-csv">Export CSV ↗</button><button class="button light" id="refresh-entries">Refresh ↻</button></div></div>${result.entries.length?result.entries.map(e=>`<article class="review-entry" data-entry="${esc(e.id)}"><header><strong>${esc(c.actions.find(a=>a.id===e.action_id)?.label||'Qualified referral')} · ${e.points} points</strong>${badge(e.status)}</header><p class="meta">${esc(e.name)} · ${esc(date(e.created_at,c.timeZone))}<br>Entrant ${esc(e.user_id)}${e.disqualified?' · DISQUALIFIED':''}${e.testMode?' · TEST ONLY · Excluded from draw':''}</p><p class="meta">${e.contact?'Prize contact: '+esc(e.contact)+'<br>':''}${(e.accounts||[]).map(a=>esc(a.provider+': '+a.label+' · '+a.subject)).join('<br>')}</p><p>${esc(e.evidence||'No evidence text. See action verification method.')} ${/^https:\/\/\S+$/.test(e.evidence)?`<a class="text-link" href="${esc(e.evidence)}" target="_blank" rel="noopener noreferrer">Open evidence ↗</a>`:''}</p>${e.note?`<p>Review note: ${esc(e.note)}</p>`:''}${e.action_id!=='referral'&&!e.testMode&&!c.draw?`<textarea aria-label="Review note" placeholder="Review note (required for rejection or revocation)" maxlength="500"></textarea><div class="button-group">${e.status==='pending'?'<button class="button" data-review="approved">Approve</button><button class="button light" data-review="rejected">Reject</button>':e.status==='approved'?'<button class="button light" data-review="revoked">Revoke points</button>':''}<button class="button light" data-disqualify="${esc(e.user_id)}">Disqualify entrant</button></div>`:''}</article>`).join(''):'<div class="empty"><div><h3>All clear here.</h3><p>No entries match this filter.</p></div></div>'}<div class="button-group">${entryOffset?'<button class="button light" id="prev-entries">Previous page</button>':''}${result.nextOffset!==null?'<button class="button light" id="next-entries">Next page</button>':''}</div>`;
  $('#entry-filter').onchange=async e=>{filter=e.target.value;entryOffset=0;await renderEntries();};$('#refresh-entries').onclick=e=>busy(e.currentTarget,renderEntries);
  $('#prev-entries')?.addEventListener('click',()=>{entryOffset=Math.max(0,entryOffset-500);renderEntries().catch(e=>toast(e.message,true));});$('#next-entries')?.addEventListener('click',()=>{entryOffset=result.nextOffset;renderEntries().catch(e=>toast(e.message,true));});
  document.querySelectorAll('[data-review]').forEach(b=>b.onclick=()=>busy(b,async()=>{const row=b.closest('.review-entry');await aapi(`/campaigns/${c.id}/review`,{method:'POST',data:{entryId:row.dataset.entry,status:b.dataset.review,note:row.querySelector('textarea').value}});await renderEntries();toast('Review saved.');}));
  document.querySelectorAll('[data-disqualify]').forEach(b=>b.onclick=()=>busy(b,async()=>{const reason=b.closest('.review-entry').querySelector('textarea').value;if(!reason.trim())throw new Error('Add the reason in the review note first.');if(!confirm('Exclude this entrant from the draw? Their entries remain in the audit trail.'))return;await aapi(`/campaigns/${c.id}/disqualify`,{method:'POST',data:{userId:b.dataset.disqualify,reason}});await renderEntries();toast('Entrant excluded from the draw.');}));
  $('#export-csv').onclick=e=>busy(e.currentTarget,async()=>{
    let offset=0,rows=[];do{const page=await aapi(`/campaigns/${c.id}/entries?offset=${offset}`);rows.push(...page.entries);offset=page.nextOffset;}while(offset!==null);
    const columns=['id','user_id','name','action_id','period','status','points','evidence','note','contact','accounts','disqualified','testMode','created_at'];const cell=v=>{const t=String(v??'');return '"'+(/^[\s]*[=+\-@\t\r]/.test(t)?"'"+t:t).replaceAll('"','""')+'"';};download(c.slug+'-entries.csv',[columns.map(cell).join(','),...rows.map(r=>columns.map(k=>cell(k==='accounts'?JSON.stringify(r.accounts):r[k])).join(','))].join('\r\n'),'text/csv;charset=utf-8');toast(`Exported ${rows.length} submissions.`);
  });
}
async function renderAudit(){const result=await aapi(`/campaigns/${selected.id}/audit`);$('#studio-pane').innerHTML=`<h3>Recorded, not remembered.</h3><p class="status-message">The latest 200 campaign and entry events. Records are append-only.</p>${result.events.map(e=>`<div class="audit-row"><span>${esc(date(e.at,selected.timeZone))}</span><div><strong>${esc(e.operation)}</strong><p>${esc(e.actor==='owner'?'House owner':'Entrant '+e.actor)}</p><p>${esc(e.detail)}</p></div></div>`).join('')}`;}
function minControls(c){
  return `<div class="threshold-settings">
    <label class="field">Minimum unique entrants
      <input type="number" min="0" max="100000" step="1" name="minimumEntrants" value="${c.minimumEntrants||0}">
      <small>0 keeps the standard deadline. Otherwise each person needs one approved point. If the count is short at the deadline, entries stay open and a 24-hour countdown starts when the minimum is met.</small>
    </label>
    <label class="check-label"><input type="checkbox" name="winnerContact" ${c.winnerContact?'checked':''}><span>Require a verified X account or email for winner contact. Ask only winners for their wallet address, privately.</span></label>
  </div>`;
}
async function loadWinners(c){
  const area=$('#contact-list');
  const {contacts}=await aapi('/campaigns/'+c.id+'/winner-contacts');
  if(!area.isConnected)return;
  area.replaceChildren();
  for(const entry of contacts){
    const row=document.createElement('div');row.className='prize-winner';
    const prize=c.draw.winners.find(w=>w.rank===entry.rank);
    row.innerHTML=`<strong>${esc(prize?.prize)}</strong><span>${entry.channel==='x'?'X':'Email'}</span><code>${esc(entry.address)}</code><button class="button light" type="button">Copy contact</button>`;
    row.querySelector('button').onclick=e=>busy(e.currentTarget,async()=>{await navigator.clipboard.writeText(entry.address);toast('Contact copied.');});
    area.append(row);
  }
  $('#show-contacts').hidden=true;$('#hide-contacts').hidden=false;
}
let drawRefresh;
function drawControls(c){
  clearInterval(drawRefresh);
  const section=$('#studio-pane .form-section');
  if(c.window){
    section.querySelector('h2').insertAdjacentHTML('afterend',thresholdPanel(c));
    const close=$('#close-campaign');
    if(close)close.remove();
    if($('#run-draw')&&c.stats.pending){
      $('#run-draw').disabled=true;
      $('#run-draw').insertAdjacentHTML('beforebegin','<p>Finish pending reviews before drawing.</p>');
    }
    if(!c.draw&&c.status!=='draft'){
      const update=document.createElement('button');update.className='button light';update.textContent='Refresh status';
      update.onclick=e=>busy(e.currentTarget,()=>refresh(c.id));section.append(update);
      if(c.status!=='closed'){
        const offset=c.window.serverNow-Date.now();
        let fetching=false,last=Date.now();
        drawRefresh=setInterval(async()=>{
          if(!section.isConnected){clearInterval(drawRefresh);return;}
          if(fetching||document.hidden)return;
          const cutoff=c.window.closesAt?Date.parse(c.window.closesAt):Infinity;
          const remaining=Math.max(0,Math.ceil((cutoff-Date.now()-offset)/1000));
          const clock=section.querySelector('[data-countdown]');
          if(clock&&c.window.phase==='final')clock.textContent=[Math.floor(remaining/3600),Math.floor(remaining/60)%60,remaining%60].map(n=>String(n).padStart(2,'0')).join(':')+' left';
          if(!remaining||Date.now()-last>=45000){
            fetching=true;last=Date.now();
            try{
              const latest=await aapi('/campaigns/'+c.id);
              if(!section.isConnected||selected!==c)return;
              if(c.window.phase!==latest.window?.phase||c.revision!==latest.revision||c.window.qualified!==latest.window?.qualified){selected=latest;campaigns=campaigns.map(x=>x.id===latest.id?latest:x);render();}
            }catch{clearInterval(drawRefresh);toast('Refresh to check the latest draw status.',true);}
            finally{fetching=false;}
          }
        },1000);
      }
    }
  }
  if(c.winnerContact&&c.draw){
    section.insertAdjacentHTML('beforeend',`<h3>Private winner contacts</h3><p class="status-message">Reach out privately, confirm ownership of the winning account and request only the public Solana receiving address. No messages or transfers are sent automatically.</p>
      <button id="show-contacts" class="button">Show contacts</button><button class="button light" id="hide-contacts" hidden>Hide contacts</button><div id="contact-list"></div>`);
    $('#show-contacts').onclick=e=>busy(e.currentTarget,()=>loadWinners(c));
    $('#hide-contacts').onclick=()=>{$('#contact-list').replaceChildren();$('#show-contacts').hidden=false;$('#hide-contacts').hidden=true;};
  }
}

function renderDraw(){const c=selected;$('#studio-pane').innerHTML=`<section class="form-section"><p class="eyebrow">THE DRAW / A RECORD YOU CAN REPLAY</p><h2>A fair finish.</h2><p class="status-message">${c.window?'Entry closes automatically. The draw stays locked until the time and minimum are satisfied. Resolve pending reviews, then run the draw.':'Close entries, resolve reviews, then draw. Only approved points from eligible entrants count.'} The first draw freezes the ledger and is final; retrying returns the same result.</p><div class="notice">${c.commitment?`Seed commitment: <span class="proof">${esc(c.commitment)}</span>`:'A random seed is committed when you publish this campaign.'}</div>${c.draw?`<h3>The winners.</h3>${c.draw.winners.map(w=>`<div class="draw-winner"><strong>${esc(w.prize)}</strong>Entrant ${esc(w.participant)}<br>${w.points} eligible points · draw position ${w.rank}</div>`).join('')}<button class="button" id="download-proof">Download draw proof ↗</button><p class="status-message">Anonymous entrant IDs, point weights, snapshot hash and revealed seed allow the draw to be independently replayed. Contact winners privately.</p>`:`<p class="status-message">${c.prizes.reduce((n,p)=>n+p.quantity,0)} prize(s). ${c.allowRepeatWinners?'Repeat winners allowed.':'One prize per entrant.'}</p>${c.status!=='closed'?`<button class="button light" id="close-campaign" ${c.status==='draft'?'disabled':''}>Close entries</button>`:`<label class="field">Type ${esc(c.slug)} to confirm<input id="draw-confirm" autocomplete="off"></label><button class="button danger" id="run-draw">Freeze entries & draw winners</button>`}`}</section>`;
  drawControls(c);
  $('#close-campaign')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{if(!confirm('Close this campaign permanently? Entries stop and it cannot be reopened. You can still review submissions before the draw.'))return;await aapi(`/campaigns/${c.id}/status`,{method:'POST',data:{status:'closed',revision:c.revision}});await refresh(c.id);toast('Entries closed. Finish reviews before drawing.');}));
  $('#run-draw')?.addEventListener('click',e=>busy(e.currentTarget,async()=>{const confirmSlug=$('#draw-confirm').value;if(confirmSlug!==c.slug)throw new Error('Type the exact campaign link slug to confirm.');await aapi(`/campaigns/${c.id}/draw`,{method:'POST',data:{confirm:confirmSlug}});await refresh(c.id);toast('Draw recorded. The proof is ready to download.');}));
  $('#download-proof')?.addEventListener('click',()=>download(c.slug+'-draw-proof.json',c.draw));
}
addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
