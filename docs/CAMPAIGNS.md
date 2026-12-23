# House campaigns

An unlinked campaign system at `/campaigns`. The owner studio is
`/campaigns/admin`; `/campaigns/preview` is an explicitly labelled, non-writing
example. Nothing is added to the site navigation or sitemap. The established
token giveaways, raiders, Goods, payments and their ledgers are separate.

The campaign pages and owner studio default to dark mode. The header's theme
button switches to light mode and stores that explicit preference locally.
Unavailable browser storage does not prevent either theme from working.

## Campaign studio 1.4

For a published or paused campaign before its deadline, open **Campaign builder → Add X post**, paste the original @bullenciagahq post link, choose a repost, quote, reply or like and set a point value. Confirm once. The service checks the original author and appends a single one-time bonus. Existing actions, approved points, prizes and draw commitment stay intact. A published bonus cannot be removed or repriced. The new action appears for all entrants when they refresh. Announce optional bonuses in your rules in advance. The X developer rules on incentives still apply.

For a House group membership step, select **Join Telegram → BULLENBOT · automatic**. The private bot link expires in ten minutes. Start the bot, copy its campaign code and paste it back in the same browser. Only the bot service checks membership and only after a valid code. It never needs a Telegram login code. The studio Connections tab tests group admin access without sending messages. Direct Telegram OAuth remains available for separately configured groups.

X uses read-only user authorization. If your account predates the app switch, reconnect X once. The owner can test app-only access under Connections. Entrants can verify a quote or reply directly or paste their post link. The service verifies the author, reference type, original post, ID and time. Unsupported or incomplete reads fail without awarding points.

## Campaign studio 1.3

With no published campaigns, the directory shows a labelled example. The example
uses only in-memory toggles for its points. Opening and resetting the steps
does not create entries or load a draft. The owner can preview unsaved content
in the protected studio. Replace placeholder prizes, check the device-local
dates, and complete the eligibility, rules and privacy fields before publishing.
A separate server check rejects placeholder prizes.

For the optional post-like action, paste the original X post URL. The builder
extracts the ID. The service checks that the post is unique in the campaign.
Check current platform terms before incentivizing social activity, including
[X developer policy](https://docs.x.com/developer-terms/policy).
The account action checks a verified identity from the configured on display.
email service. Existing and new email accounts qualify once. This does not
prove a new signup, a public profile or activity in the app. No marketing
permission is requested by that action.

## Campaign lifecycle

Create a draft from a House, creative-submission or blank template. Set the cover,
description, precise prizes/quantities, dates, time zone, actions, points,
eligibility, privacy and final campaign rules. The date inputs use the operator's
device time and are stored as UTC; daily tasks reset in the campaign time zone.
The studio rejects placeholder rules at publication.

Publish when ready. A random draw seed is committed then. Published actions,
prizes, dates and rules are immutable; title, introduction and cover can be
edited. Pause/resume entry collection or close it permanently. Duplicate for
another round rather than changing the deal after entrants have joined.

Each approved point is one weighted draw entry. Pending, rejected, revoked and
disqualified submissions do not count. A unique entrant/action/period constraint
prevents duplicate claims. Follows, membership, likes and reposts of the same
target are one-time actions. Replies and other repeatable tasks may be daily.

## Actual verification

| Action | Verification |
|---|---|
| on display. account | Verified shared email identity, once per entrant |
| Free entry | Authenticated entrant and accepted current campaign rules |
| Visit a URL | Outbound visit recorded; explicitly not a follow, like, view-duration or purchase claim |
| X follow | X API following list, matched to the verified account identity |
| X repost | X API reposting accounts matched to verified entrant |
| X reply / quote | X post author, referenced target, timestamp and daily period |
| X like | User-context OAuth required for the entrant's private likes |
| Discord join | OAuth membership lookup, including completed screening |
| Telegram join | Telegram OIDC identity and Bot API membership; bot must be an administrator |
| Instagram comment | One-use comment code; owned media, API author ID, username and timestamp |
| Newsletter | Explicit permission plus a confirmed email code; saved House subscriber record |
| Question / secret code | Private accepted answers; exact matching ignoring case and whitespace |
| Instagram follows / likes / story shares | Organizer-reviewed evidence; not automatic verification |
| TikTok / Facebook / creative / custom / open-ended answers | Organizer-reviewed evidence |

YouTube's API policies prohibit incentivized engagement. The generic review action
is not permission to reward prohibited views, likes, shares or subscriptions.

Where direct X OAuth is not configured, the existing app bearer credential can
verify a one-use public nonce post. The author returned by X, not the handle typed
into a URL, becomes the entrant's identity. The flow is browser-bound, expires in
15 minutes, and can sign an entrant in without a wallet. No post is made by this
app; the entrant chooses to publish the verification post and may delete it
after checking. Public proof cannot read private likes.

X relationship scans have a five-page budget. A truncated/partial result,
permission failure, exhausted API credits, timeout or rate limit never earns
points. A successful check is evidence at that time, not continuous monitoring.
Private, deleted or inaccessible posts may need manual review. This application
does not bypass provider access or claim API verification for unsupported actions.

Optional OAuth X and Discord tokens use AES-GCM encryption with identity-bound
additional authenticated data. Token refresh stays on the server. OAuth state,
PKCE for X and Telegram, browser cookies and single-use expiry guard sign-in/linking.

Wallet sign-in uses a domain-bound, short-lived Ed25519 message challenge. It does
not request a transaction. Wallet ownership alone does not prove a unique human.
Identity uniqueness, duplicate constraints, per-IP/user throttles, review and
disqualification are basic abuse controls, not a claim of perfect bot detection.

Email sign-in optionally reuses the existing on display. account service. The
entrant requests an eight-digit code and submits it in the same browser within
ten minutes. Delivery and verification are rate-limited; five failed code checks
lock a request. The service must return a confirmed email and stable user ID.
Typed addresses alone never create campaign identities. An authenticated entrant
can link email without changing their entrant ID; an email already linked to a
different entrant cannot be taken over or silently merged.

If a linked login uses a different address, the entrant should open **Your
account** in on display. and use the primary address shown there. Request
the code in the original campaign tab. An address the provider cannot use
receives inline guidance. No alternate address is disclosed or retried.
A failed send saves no new challenge. Throttling and outages remain separate
from address errors.

For joined entrants the on display. action offers an explicit verify-and-claim
button. The normal account claim runs only after successful verification on
the same entrant. If the second request fails, the verified user can retry
the claim without another code. Ordinary sign-in never claims this step.

Email sign-in stores a namespaced provider ID and masked email label, not the returned
account-service access or refresh token. The short-lived full email challenge is
removed on success, cancellation or expiry. The temporary provider session is
revoked locally after verification; other on display. sessions are unaffected.
No collection, wallet or private application data is read. The email form explains
the shared service and that sign-in is not marketing consent. The example page
keeps email/social sign-in disabled; use `/campaigns` to connect an account.

## Automatic verification additions (v1.2.0)

In the builder choose **Automatic answer / code check** for a question and enter
1–20 accepted answers, one per line. Answers are withheld from every public API
response, entry evidence and draw proof. Normalization is NFKC, trimmed/collapsed
whitespace and lowercase, then exact comparison. Five attempts per entrant/action
per ten-minute bucket; no fuzzy/AI grading. These are once-only actions.

**Email confirmation & consent** creates the native House newsletter list, not
an external mailing-provider subscription. The entrant must already be signed in
and have joined the campaign. An unchecked consent box displays the organizer's
exact saved wording. A separate one-use, entrant/action/campaign-bound code request
confirms the email with the existing account service. It expires after ten minutes,
locks after five failed attempts, and cannot silently merge another entrant's
email. Existing email sign-in never qualifies by itself.

The subscriber's full email and unsubscribe token are AES-GCM encrypted. Consent
wording and confirmation times are retained separately. Connections → Export
confirmed subscribers exports active addresses with consent history and an
unsubscribe URL; no mailing is sent. Use a fresh export immediately before a send
and include the provided unsubscribe URL. Unsubscribe works without signing in
through the email link, and from the participant's account preferences. It does
not revoke already-earned entries. Do not promise external mailing-list sync.

**Telegram API check** uses standard Telegram OIDC authorization-code login with
PKCE, browser-bound state and a one-use nonce. RS256 ID tokens are checked against
Telegram's fixed JWKS endpoint, issuer, audience, nonce, timestamp and numeric user
ID. No phone or direct-message permissions are requested. Membership checks first
confirm the bot's administrator status, then inspect the signed-in user's current
membership; a pending join request is not membership. Bot webhooks stay untouched.

**Instagram API check** only applies to comments on a post owned by the configured
professional account. The entrant requests a fifteen-minute code for their stated
username, adds it as a separate word in a new comment, and clicks Check & claim.
The API must return a matching author username and stable ID, timestamp, exact
code and correct media/permalink. Typed handles alone prove nothing. A single
Instagram identity cannot be attached to multiple entrants. Comment scans are
bounded to five pages of 100; an incomplete scan or missing identity fails closed.
No follow, like or story-share inference is made. API access must be tested with
the actual professional account before relying on a live campaign.

Drafts accept every supported action. Only optional new House post bonuses can be appended after publication. Existing published rules remain immutable;
duplicate a published campaign to change verification methods. Provider checks
record status at verification, not continuous membership/subscription monitoring.

## Referrals, review and draws

Referrals are attributed at join, cannot be changed afterwards, and cannot refer
the same account. A referral pays only after a referred entrant has an approved
API/manual action or confirmed newsletter opt-in; visits, free entries and fixed-answer checks alone do not qualify. Campaign caps apply.
Loss of qualification or disqualification revokes the derived reward.

The studio has approve/reject/revoke, an explicit exclusion reason, recorded
activity and paginated CSV export with formula escaping. For campaigns without the verified-contact setting, contact is optional,
collected for prize administration only. Owner exports include connected account
identifiers, but never access tokens. No promotional mailing is performed.

Close the campaign, resolve pending submissions, then type its slug to draw.
The snapshot is permanently frozen. SHA-256 rejection sampling selects by weight
with or without repeat winners, as configured before launch. Repeating the draw
request returns the existing result; there is no silent reroll. If there are
fewer eligible distinct entrants than prizes, unfilled prizes remain unassigned.
The public proof includes anonymous entrant IDs, weights, seed commitment,
revealed seed, canonical snapshot and hash. `selectWinners` in
`src/campaigns/model.mjs` replays it. It is auditable randomness, not an externally
audited competition or a guarantee that an operator cannot abandon a campaign.
Prizes are delivered manually; the app never transfers assets.

## Hosting and credentials

`src/campaigns-gateway.mjs` serves the private-discovery frontend and proxies only
the campaign API. A dedicated `bullenciaga-campaigns` Worker, accessible through
the website service binding, owns a SQLite Durable Object. Staging uses the
separate `bullenciaga-campaigns-staging` namespace and origin. No existing dataset
is migrated or reused.

The studio uses the existing `CONTROL_AUTH` service's auth-only probe and House
control credential. The browser keeps the key only in tab memory. Requests are
same-origin and non-cached. No credential is included in public assets.

Optional server secrets (never commit values):

- `CAMPAIGNS_X_BEARER`: existing app bearer for public X identity and checks.
- `CAMPAIGNS_TOKEN_KEY`: at least 32 random characters, needed for OAuth storage.
- `CAMPAIGNS_X_CLIENT_ID`, `CAMPAIGNS_X_CLIENT_SECRET`: OAuth X app.
- `CAMPAIGNS_DISCORD_CLIENT_ID`, `CAMPAIGNS_DISCORD_CLIENT_SECRET`: Discord app.
- `CAMPAIGNS_TELEGRAM_CLIENT_ID`, `CAMPAIGNS_TELEGRAM_CLIENT_SECRET`: Telegram
  Login credentials from BotFather. Register `https://bullenciaga.com` and
  `https://bullenciaga.com/campaigns/api/oauth/telegram/callback` as Allowed URLs;
  use RS256 signing. These are different from the bot token.
- `CAMPAIGNS_TELEGRAM_BOT_TOKEN`: existing bot token, used read-only for membership.
  Add that bot as an administrator of each target group/channel. Never reset its
  token or replace an existing webhook just to enable campaigns.
- `CAMPAIGNS_INSTAGRAM_ACCESS_TOKEN`, `CAMPAIGNS_INSTAGRAM_ACCOUNT_ID`: connected
  professional account with comment-management permission. For Facebook Login:
  `instagram_basic`, `instagram_manage_comments`, `pages_read_engagement` and the
  relevant Page access; for Instagram Login: `instagram_business_basic` and
  `instagram_business_manage_comments`. App roles/review and token expiry apply.
- `CAMPAIGNS_INSTAGRAM_LOGIN`: optional `facebook` (default) or `instagram`.
- `CAMPAIGNS_INSTAGRAM_GRAPH_VERSION`: optional version, default `v25.0`.
- `CAMPAIGNS_AUTH_URL`, `CAMPAIGNS_AUTH_PUBLISHABLE_KEY`: existing Supabase email
  account service, using only its publishable key. Never use an admin/service key.

Callbacks are exactly
`https://bullenciaga.com/campaigns/api/oauth/x/callback` and
`https://bullenciaga.com/campaigns/api/oauth/discord/callback`; staging uses its
own website origin. Scopes are read-only. Provider API usage/billing remains the
owner's existing account responsibility. Missing integrations remain disabled;
organizer review is explicitly selectable instead.

Register the X callback in the X developer app and the Discord callback in the
Discord developer application's OAuth2 settings. The Discord OAuth client secret
is separate from the bot token; campaign sign-in does not need or rotate a bot
token. Preserve the campaign encryption key across releases, or existing social
connections will need to reconnect.

The established website release pipeline deploys the isolated campaign service
before the frontend binding. SQLite objects are created on first access. Initial
deployment creates no active campaign, participant or real draw. Cloudflare's
SQLite Durable Object recovery history is available independently of code
rollback. Never delete the namespace to roll back code.

## Validation

`npm test` includes campaign domain, security, duplicate, review, referral,
OAuth, email verification/linking, Telegram signed identity/membership, Instagram comment proof, newsletter consent/export/unsubscribe, private answers, X verification, wallet and draw replay tests. `qa/campaigns` contains a
local-only in-memory fixture server, a browser acceptance runner and a native
workerd SQLite smoke test. Fixture credentials/data are never part of a deployed
Worker or static site. `qa/smoke-campaigns.mjs` checks deployed pages and read-only
API contracts without creating entrants or prizes.

Start the local fixture with `CAMPAIGN_TEST_EMAIL=1` to run
`qa/campaigns/auth-theme-browser.mjs`. That opt-in fixture intercepts all email
provider calls locally; it cannot send real email. Browser checks cover invalid
and valid codes, sessions, logout, narrow screens, stored theme choices and
blocked-storage fallback.

The automatic browser fixture uses `CAMPAIGN_TEST_EMAIL=1
CAMPAIGN_TEST_AUTOMATIC=1 CAMPAIGN_TEST_PORT=8841 node qa/campaigns/dev-server.mjs`
followed by `qa/campaigns/automatic-browser.mjs`. All provider calls are intercepted;
no real messages, social actions, newsletter subscribers or entries are created.

## Research references

- [Gleam competitions](https://gleam.io/docs/competitions): configurable actions,
  hosted campaigns, referral sharing, entry reporting and draws.
- [Gleam Instagram actions](https://gleam.io/docs/actions/instagram): the
  distinction between visits and platform-verifiable engagement.
- [X OAuth with PKCE](https://docs.x.com/fundamentals/authentication/oauth-2-0/authorization-code).
- [X following](https://docs.x.com/x-api/users/get-following),
  [liked posts](https://docs.x.com/x-api/users/get-liked-posts),
  [reposted by](https://docs.x.com/x-api/posts/get-reposted-by).
- [Discord OAuth](https://discord.com/developers/docs/topics/oauth2).
- [Cloudflare SQLite Durable Objects](https://developers.cloudflare.com/durable-objects/best-practices/access-durable-objects-storage/).

- [Telegram Login / OIDC](https://core.telegram.org/bots/telegram-login).
- [Telegram getChatMember](https://core.telegram.org/bots/api#getchatmember).
- [Meta's Instagram API collection](https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api): professional account access and comment permissions.
- [YouTube API developer policies](https://developers.google.com/youtube/terms/developer-policies#f.-user-experience).

## HERD campaign 1.5

The permanent share URL is https://bullenciaga.com/campaigns/herd. It serves
fixed, public Open Graph and large X card tags with the House artwork.
The example before launch is a local simulation. It never requests private
draft data. The previous unused Guest Pass slug redirects to this URL.
After publication, the same URL displays the public campaign.

On the live HERD page, Continue with X starts the existing read-only sign-in
flow after a click. Email, connected platforms and detected wallets remain
available under the other sign-in options. Sign-in never enrolls an entrant.
The user chooses how to be contacted, accepts the rules and joins separately.
Returning participants should use the same sign-in as before.

The HERD reply and quote composers include #bullenciaga. Both recent search
and a pasted post link must return text from the connected author with the
correct direct reference and timestamp. The service requires the standalone
tag, case insensitive, plus written text beyond links, mentions, numbers and
tags. For the existing giveaway a one-time event marks the change. Earlier
posts may use #giveaway with text. Approved claims remain intact. This check
does not determine originality or whether the writing answers the question.

Open **Qualified** in the owner studio for a private list of people, entry
totals and a CSV. The totals use the same eligibility query as the draw.
A verified X username is shown when present. Otherwise the studio uses a
short entrant ID. Winner contact details are separate.

Only the numeric House X identity is a test account in HERD. It can run
repeat X checks without saving claims. Its existing entries stay in review
history marked test-only. Test activity cannot inflate public totals, start
the threshold clock, create referral rewards or enter the draw. Other
campaigns and unrelated accounts are unaffected.

The owner studio offers a caption and link. Post the text with its URL and no
separate media attachment. Paste the original House post URL into Link the
launch post, then confirm. Opening on publication shifts the saved duration
to start now. Uncheck that option to retain the selected dates. The verifier
resolves the post author, ID and time on X before committing any changes.
Four one-time X actions share that post. Like earns 2, repost 3, quote 5 and
direct reply 1. Quotes and replies can qualify from the original post time,
including the handoff gap. The follow is a separate account check.
If the owner publishes early the waiting steps cannot award points until a
valid URL is attached. Linking is atomic and allowed once. Other post bonuses
continue to work independently.

The YouTube action records only a channel visit. Subscribing is optional and
the campaign does not claim to verify a subscriber.

Share on X and Copy link are unscored. X shortcuts open a confirmation or
an editable composer. The three HERD picks suggest different captions and
have no effect on prize allocation. If X renders the post URL as a plain link,
copy the caption and choose Repost → Quote on the original. Only a native
quote or a direct reply with the correct reference qualifies.

Verify checks one page of recent posts for the connected author and target.
If X search cannot find it, paste the link to your own post. The same author,
reference, time and one-use proof checks apply to both routes. The ledger
keeps the canonical proof URL, never the editable caption. No background
searches or points for opening X. Check each platform's current
promotional rules before opening participation. No announcement, approval of
platform terms, messaging, prize transfer or draw is triggered by deployment.

To regenerate the preview, run node scripts/campaigns/herd-card.mjs with
Playwright available. The card uses the three existing collection images and
the House webfont. The participant view reuses the homepage X, Discord and
YouTube marks, Telegram's official t_logo.svg and the on display. framing mark.

## 1.6 · Entry minimum and winner contact

The minimum is optional and locked when the campaign is published. With a nonzero minimum, count distinct eligible campaign accounts with at least one approved, positive entry. Multiple identities on one account, repeat actions, pending or rejected claims and excluded accounts do not add people. This counts accounts. Reviewers must still examine suspected duplicate people before freezing the draw.

The scheduled deadline remains in endsAt. The API window includes the phase, server clock, qualified count, minimum, time the minimum was reached and effective cutoff. If the threshold is met before the scheduled deadline, close at that deadline. Otherwise stay open past the scheduled time. The transaction that crosses the threshold during extended entry records the start of the final 24 hours. Further entries do not move it. Dates use UTC milliseconds, including across daylight-saving changes. The server evaluates the deadline on each request and checks again when committing entries, even if nobody has the page open. A pause does not stop time.

A revocation or exclusion that takes the count below the minimum before freezing clears the threshold time. If the original deadline has passed, entry reopens until the minimum qualifies again and a fresh 24 hours elapse. Additional actions and provider claims honor the effective window. Early manual closure cannot bypass the gate. The organizer still resolves any pending reviews and initiates the final draw. No automatic draw or transfer occurs.

When verified contact is enabled, entrants choose a linked X account or email confirmed with the existing sign-in flow. The encrypted email offer expires after one hour if unused. No wallet address is collected at entry. The chosen contact is encrypted separately from entry records and intentionally omitted from the public proof and ordinary entry export. Only an authenticated owner can load the drawn winners' contacts from Draw & proof. The operator contacts winners privately through their selected channel and requests only the public receiving address after confirming control. The system never sends outreach automatically.
