import { HOUSE_X, fail, randomToken, campaignWindow } from './model.mjs';

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS campaigns(id TEXT PRIMARY KEY,slug TEXT NOT NULL UNIQUE,doc TEXT NOT NULL,status TEXT NOT NULL,revision INTEGER NOT NULL,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,seed TEXT,commitment TEXT,snapshot TEXT,draw TEXT);
CREATE TABLE IF NOT EXISTS campaign_thresholds(campaign_id TEXT PRIMARY KEY, reached_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS winner_contacts(campaign_id TEXT NOT NULL,user_id TEXT NOT NULL,channel TEXT NOT NULL,sealed TEXT NOT NULL,PRIMARY KEY(campaign_id,user_id));
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT NOT NULL,created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS identities(provider TEXT NOT NULL,subject TEXT NOT NULL,user_id TEXT NOT NULL,label TEXT NOT NULL,tokens TEXT,PRIMARY KEY(provider,subject),UNIQUE(user_id,provider));
CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,user_id TEXT NOT NULL,expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS challenges(id TEXT PRIMARY KEY,kind TEXT NOT NULL,doc TEXT NOT NULL,expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS members(campaign_id TEXT NOT NULL,user_id TEXT NOT NULL,code TEXT NOT NULL UNIQUE,referrer TEXT,consent_revision INTEGER NOT NULL,joined_at INTEGER NOT NULL,disqualified INTEGER NOT NULL DEFAULT 0,reason TEXT NOT NULL DEFAULT '',contact TEXT NOT NULL DEFAULT '',PRIMARY KEY(campaign_id,user_id));
CREATE TABLE IF NOT EXISTS entries(id TEXT PRIMARY KEY,campaign_id TEXT NOT NULL,user_id TEXT NOT NULL,action_id TEXT NOT NULL,period TEXT NOT NULL,status TEXT NOT NULL,points INTEGER NOT NULL,evidence TEXT NOT NULL,proof TEXT NOT NULL,proof_key TEXT,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,note TEXT NOT NULL DEFAULT '',UNIQUE(campaign_id,user_id,action_id,period));
CREATE UNIQUE INDEX IF NOT EXISTS unique_social_evidence ON entries(campaign_id,action_id,proof_key) WHERE proof_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS entries_review ON entries(campaign_id,status,created_at);
CREATE INDEX IF NOT EXISTS entries_member ON entries(campaign_id,user_id);
CREATE TABLE IF NOT EXISTS visits(campaign_id TEXT NOT NULL,user_id TEXT NOT NULL,action_id TEXT NOT NULL,period TEXT NOT NULL,started_at INTEGER NOT NULL,PRIMARY KEY(campaign_id,user_id,action_id,period));
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY AUTOINCREMENT,at INTEGER NOT NULL,actor TEXT NOT NULL,operation TEXT NOT NULL,subject TEXT NOT NULL,detail TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS rate_limits(key TEXT PRIMARY KEY,count INTEGER NOT NULL,expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS newsletter_subscribers(user_id TEXT PRIMARY KEY,email_hash TEXT NOT NULL UNIQUE,email_cipher TEXT NOT NULL,label TEXT NOT NULL,confirmed_at INTEGER NOT NULL,unsubscribed_at INTEGER,unsubscribe_hash TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS newsletter_consents(campaign_id TEXT NOT NULL,user_id TEXT NOT NULL,action_id TEXT NOT NULL,confirmed_at INTEGER NOT NULL,consent_text TEXT NOT NULL,PRIMARY KEY(campaign_id,user_id,action_id));
`;
const QUALIFIED="e.status='approved' AND e.points>0 AND m.disqualified=0";
export class CampaignStore {
  constructor(sql, transaction) { this.sql=sql;this.transaction=transaction;sql.exec(SCHEMA);
    // Record the cutover once on upgrade for a running giveaway. A fresh
    // campaign created under this release has no legacy verification window.
    const live=this.one("SELECT id,snapshot,status FROM campaigns WHERE slug='herd' AND commitment IS NOT NULL");
    if(live){
      this.transaction(()=>{
        let event=this.one("SELECT at,detail FROM audit WHERE subject=? AND operation='herd.post-policy' ORDER BY id LIMIT 1",live.id);
        if(!event){
          if(live.snapshot||!['live','paused'].includes(live.status))return;
          event={at:Math.floor(Date.now()/1000)*1000};
          this.log('system','herd.post-policy',live.id,{tag:'#bullenciaga',previous:'#giveaway'},event.at);
          this.syncThreshold(this.requireCampaign(live.id),event.at);
        }
        if(!event.detail||JSON.parse(event.detail).previous)this.switchAt={campaign:live.id,at:event.at};
      });
    }
  }
  all(q,...args){return this.sql.exec(q,...args).toArray();}
  one(q,...args){return this.all(q,...args)[0] || null;}
  run(q,...args){return this.sql.exec(q,...args);}
  campaign(id){
    const c=this.one('SELECT * FROM campaigns WHERE id=? OR slug=?',id,id);
    if(!c)return null;
    c.doc=JSON.parse(c.doc);
    if(c.doc.slug==='herd')c.tagChangedAt=this.switchAt?.campaign===c.id?this.switchAt.at:0;
    if(c.doc.minimumEntrants){
      const stamp=this.one('SELECT reached_at FROM campaign_thresholds WHERE campaign_id=?',c.id);
      c.window=campaignWindow(c,this.qualifiedCount(c.id),stamp?.reached_at);
      // The time gate operates even with no browser open and no timer worker.
      if(c.window.phase==='closed')c.status='closed';
    }
    return c;
  }
  // Only the verified, immutable House X identity is a tester, and only on HERD.
  // Never use a display name or a browser-supplied flag to decide eligibility.
  tester(id){
    return this.one("SELECT i.user_id FROM campaigns c JOIN identities i ON i.provider='x' AND i.subject=? WHERE c.id=? AND c.slug='herd'",HOUSE_X,id)?.user_id||'';
  }
  pool(id){
    const test=this.tester(id);
    return {
      from:`FROM entries e JOIN members m ON m.campaign_id=e.campaign_id AND m.user_id=e.user_id
        WHERE e.campaign_id=? AND e.user_id<>? AND NOT (e.action_id='referral' AND e.period=?)`,
      args:[id,test,test]
    };
  }
  qualifiedCount(id){
    const {from,args}=this.pool(id);
    return this.one(`SELECT count(DISTINCT e.user_id) AS n ${from} AND ${QUALIFIED}`,...args).n;
  }
  pendingCount(id){
    const {from,args}=this.pool(id);
    return this.one(`SELECT count(*) AS n ${from} AND e.status='pending'`,...args).n;
  }
  qualifiedRows(id,offset=null){
    const {from,args}=this.pool(id);
    const totals=`SELECT e.user_id,sum(e.points) AS points ${from} AND ${QUALIFIED} GROUP BY e.user_id`;
    // The draw always uses the same canonical order. Only the authenticated
    // studio reads display names, and never puts them in the frozen proof.
    if(offset===null)return this.all(totals+' ORDER BY e.user_id',...args);
    return this.all(`SELECT t.user_id,t.points,x.label AS handle FROM (${totals}) t
      LEFT JOIN identities x ON x.user_id=t.user_id AND x.provider='x'
      ORDER BY t.points DESC,t.user_id LIMIT 101 OFFSET ?`,...args,offset);
  }
  // Call only in the same SQLite transaction as the eligibility change.
  syncThreshold(c,now=Date.now()){
    if(!c.doc.minimumEntrants||c.snapshot)return;
    const count=this.qualifiedCount(c.id);
    if(count>=c.doc.minimumEntrants){
      const first=this.one('INSERT INTO campaign_thresholds(campaign_id,reached_at) VALUES(?,?) ON CONFLICT(campaign_id) DO NOTHING RETURNING reached_at',c.id,now);
      if(first)this.log('system','minimum.reached',c.id,{count,finalDay:now>=Date.parse(c.doc.endsAt)},now);
    }else if(this.one('DELETE FROM campaign_thresholds WHERE campaign_id=? RETURNING reached_at',c.id)){
      this.log('system','minimum.lost',c.id,{count},now);
    }
  }
  requireCampaign(id){const r=this.campaign(id);if(!r)fail('NOT_FOUND','Campaign not found.',404);return r;}
  log(actor,operation,subject,detail={},now=Date.now()){this.run('INSERT INTO audit(at,actor,operation,subject,detail) VALUES(?,?,?,?,?)',now,actor,operation,subject,JSON.stringify(detail));}
  rate(key,limit,now,period=60000){
    const bucket=Math.floor(now/period),k=`${key}:${bucket}`;
    const count=this.one('INSERT INTO rate_limits(key,count,expires_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 RETURNING count',k,now+period*2).count;
    if(count>limit)fail('RATE_LIMIT','Please wait a moment before trying again.',429);
  }
  clean(now){this.run('DELETE FROM rate_limits WHERE expires_at<?',now);this.run('DELETE FROM challenges WHERE expires_at<?',now);this.run('DELETE FROM sessions WHERE expires_at<?',now);this.run('DELETE FROM visits WHERE started_at<?',now-2*86400000);}
  identify(provider,subject,label,existing=null){
    return this.transaction(()=>{
      const identity=this.one('SELECT * FROM identities WHERE provider=? AND subject=?',provider,subject);
      if(identity){if(existing && identity.user_id!==existing)fail('IDENTITY_IN_USE','That account is already attached to another entrant.',409);return identity.user_id;}
      const user=existing || crypto.randomUUID();
      if(this.one('SELECT 1 FROM identities WHERE user_id=? AND provider=?',user,provider))fail('ACCOUNT_ALREADY_LINKED','This entrant already has an account connected for that platform.',409);
      if(!existing)this.run('INSERT INTO users VALUES(?,?,?)',user,label.slice(0,80),Date.now());
      this.run('INSERT INTO identities(provider,subject,user_id,label) VALUES(?,?,?,?)',provider,subject,user,label.slice(0,100));return user;
    });
  }
  join(c,user,ref,now,contact=''){
    let member=this.one('SELECT * FROM members WHERE campaign_id=? AND user_id=?',c.id,user);
    if(member)return member;
    const referrer=ref?this.one('SELECT * FROM members WHERE campaign_id=? AND code=? AND disqualified=0',c.id,ref):null;
    if(referrer?.user_id===user)fail('SELF_REFERRAL','You cannot refer yourself.');
    this.run('INSERT INTO members(campaign_id,user_id,code,referrer,consent_revision,joined_at,contact) VALUES(?,?,?,?,?,?,?)',c.id,user,randomToken().slice(0,16),referrer?.user_id || null,c.revision,now,contact);
    return this.one('SELECT * FROM members WHERE campaign_id=? AND user_id=?',c.id,user);
  }
  referral(c,user,now){
    if(!c.doc.referral.enabled)return;
    const test=this.tester(c.id);
    const member=this.one('SELECT * FROM members WHERE campaign_id=? AND user_id=?',c.id,user);if(!member?.referrer||member.disqualified||user===test||member.referrer===test)return;
    const referrer=this.one('SELECT * FROM members WHERE campaign_id=? AND user_id=? AND disqualified=0',c.id,member.referrer);if(!referrer)return;
    const count=this.one("SELECT count(*) AS n FROM entries WHERE campaign_id=? AND user_id=? AND action_id='referral' AND period<>? AND status='approved'",c.id,member.referrer,test).n;
    if(count>=c.doc.referral.cap)return;
    const qualifyingIds=c.doc.actions.filter(a=>['api','review','confirmation','bot'].includes(a.mode)).map(a=>a.id);
    const qualified=this.all("SELECT action_id FROM entries WHERE campaign_id=? AND user_id=? AND status='approved'",c.id,user).some(e=>qualifyingIds.includes(e.action_id));
    if(!qualified)return;
    this.run("INSERT INTO entries(id,campaign_id,user_id,action_id,period,status,points,evidence,proof,created_at,updated_at) VALUES(?,?,?,'referral',?,'approved',?,'',?,?,?) ON CONFLICT(campaign_id,user_id,action_id,period) DO UPDATE SET status='approved',updated_at=excluded.updated_at",crypto.randomUUID(),c.id,member.referrer,user,c.doc.referral.points,JSON.stringify({qualifiedEntrant:user}),now,now);
  }
  reconcileReferral(c,user,now){
    const member=this.one('SELECT * FROM members WHERE campaign_id=? AND user_id=?',c.id,user);if(!member?.referrer)return;
    const ids=c.doc.actions.filter(a=>['api','review','confirmation','bot'].includes(a.mode)).map(a=>a.id);
    const stillQualified=!member.disqualified && this.all("SELECT action_id FROM entries WHERE campaign_id=? AND user_id=? AND status='approved'",c.id,user).some(e=>ids.includes(e.action_id));
    if(!stillQualified)this.run("UPDATE entries SET status='revoked',note='Referred entrant no longer qualifies',updated_at=? WHERE campaign_id=? AND user_id=? AND action_id='referral' AND period=?",now,c.id,member.referrer,user);
    else this.referral(c,user,now);
  }
  stats(campaign,user=null){
    const {from,args}=this.pool(campaign);
    const test=args[1];
    // The tester keeps private feedback. Their entries and referrals are
    // outside all public totals, the minimum clock and the actual draw.
    const query=user===test?`FROM entries e JOIN members m ON m.campaign_id=e.campaign_id AND m.user_id=e.user_id
      WHERE e.campaign_id=? AND e.user_id=?`:from+(user?' AND e.user_id=?':'');
    const params=user===test?[campaign,user]:user?[...args,user]:args;
    const totals=this.one(`SELECT count(*) AS actions,
      coalesce(sum(CASE WHEN ${QUALIFIED} THEN e.points ELSE 0 END),0) AS points,
      sum(CASE WHEN e.status='pending' THEN 1 ELSE 0 END) AS pending ${query}`,...params);
    const entrants=this.one('SELECT count(*) AS n FROM members WHERE campaign_id=? AND disqualified=0 AND user_id<>?',campaign,test).n;
    return {...totals,pending:totals.pending||0,entrants};
  }
}
