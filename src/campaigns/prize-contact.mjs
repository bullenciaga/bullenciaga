import {fail} from './model.mjs';
import {seal,unseal} from './providers.mjs';

const context=(campaign,user)=>'prize-contact:'+campaign.id+':'+user;
const pending=(store,c,user)=>store.one("SELECT doc FROM challenges WHERE id=? AND kind='contact' AND expires_at>?",context(c,user),Date.now());
const linkedX=(store,user)=>store.one("SELECT label,subject FROM identities WHERE provider='x' AND user_id=?",user);

// Offer the just-verified address for this join only. The browser only sees its masked label.
export async function offerEmail(store,env,slug,user,email){
  if(!slug||typeof slug!=='string')return;
  const c=store.campaign(slug);
  if(!c?.doc.winnerContact||c.status!=='live'||store.one('SELECT 1 FROM members WHERE campaign_id=? AND user_id=?',c.id,user))return;
  const key=context(c,user);
  const sealed=await seal({email},env,key);
  store.run("INSERT OR REPLACE INTO challenges(id,kind,doc,expires_at) VALUES(?,'contact',?,?)",key,JSON.stringify({sealed}),Date.now()+3600000);
}
export function channels(store,c,user){
  if(!c.doc.winnerContact)return {};
  const enrolled=store.one('SELECT channel FROM winner_contacts WHERE campaign_id=? AND user_id=?',c.id,user);
  if(enrolled)return {contactChannel:enrolled.channel};
  const x=linkedX(store,user);
  return {contactOptions:{x:x?.label||null,email:pending(store,c,user)?store.one("SELECT label FROM identities WHERE user_id=? AND provider='email'",user)?.label:null}};
}
export async function verifiedContact(store,env,c,user,channel){
  if(!c.doc.winnerContact)return null;
  if(channel==='email'){
    const entry=pending(store,c,user);
    if(entry)return {channel,sealed:JSON.parse(entry.doc).sealed};
  }
  if(channel==='x'){
    const account=linkedX(store,user);
    if(account&&/^[a-zA-Z0-9_]{1,15}$/.test(account.label))return {channel,sealed:await seal({handle:account.label,subject:account.subject},env,context(c,user))};
  }
  fail('CONTACT_REQUIRED','Verify your email or connect X so we can reach you if you win.',409);
}
export function keepContact(store,c,user,contact){
  store.run('INSERT INTO winner_contacts(campaign_id,user_id,channel,sealed) VALUES(?,?,?,?)',c.id,user,contact.channel,contact.sealed);
  store.run("DELETE FROM challenges WHERE id=? AND kind='contact'",context(c,user));
}
export async function winnerContacts(store,env,c){
  if(!c.draw||!c.doc.winnerContact)fail('NO_WINNERS','Winner contacts are available only after the draw.',409);
  return Promise.all(JSON.parse(c.draw).winners.map(async w=>{
    const row=store.one('SELECT channel,sealed FROM winner_contacts WHERE campaign_id=? AND user_id=?',c.id,w.participant);
    if(!row)fail('CONTACT_UNAVAILABLE','A winner contact is missing.',409);
    const value=await unseal(row.sealed,env,context(c,w.participant));
    const current=row.channel==='x'?linkedX(store,w.participant):null;
    const label=current&&current.subject===value.subject?current.label:value.handle;
    return {rank:w.rank,channel:row.channel,address:row.channel==='x'?'@'+label:value.email};
  }));
}
