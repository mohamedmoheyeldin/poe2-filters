# Grinding Gear Games — Exactly What To Do

## ⚠️ Current status (checked Dec 6, 2026)

GGG's developer page currently says: **"We are currently unable to process new applications."** Registration is closed right now. The app can't sign real players into the cloud until GGG reopens registration and approves you.

What that means for you:
- **Build everything now** against the mock GGG server. The local-filter features ship immediately.
- **Check the page regularly:** https://www.pathofexile.com/developer/docs#gettingstarted (the "Registering your Application" section) and the changelog: https://www.pathofexile.com/developer/docs/changelog
- When it reopens, follow the instructions shown there. In the past, requests went by email to **oauth@grindinggear.com**. You can still send the email below now and ask to be considered when they reopen; just don't expect a quick reply.

## 1. Rules your product must follow (from GGG's developer docs)

- **One product per registered application.** Our design registers only the cloud website/service; the desktop app talks to our server, never to GGG.
- **No credentials in code or in distributed binaries.** The client secret lives only in Cloudflare Worker secrets.
- **Executables must use public clients** if they call GGG. Ours doesn't call GGG at all, which avoids this.
- **GGG prefers websites.** They call them the safest kind of application for players.
- **Mandatory User-Agent:** `OAuth <clientId>/<version> (contact: <email>)`.
- **Third-party notice** in a visible place: *"This product isn't affiliated with or endorsed by Grinding Gear Games in any way."* No GGG logos used to look official.
- **No commercial use of GGG's IP.** Keep it free. If you ever add donations, ask GGG first.
- **Respect rate limits and avoid invalid requests (4xx).** Repeated violations can get the app revoked.
- Follow GGG's Terms of Use & Privacy Policy, and respect players' privacy (you'll publish your own privacy page).
- Only documented endpoints. Never use session cookies (`POESESSID`).

## 2. Have these ready before you apply

- [ ] **Product name** (`<AppName>`) and a one-line description
- [ ] **Domain live on Cloudflare** with the landing page, privacy page and terms page already up (shows you're serious; see CLOUDFLARE_SETUP.md)
- [ ] **Public GitHub repo** for the app + cloud code
- [ ] **Your PoE account name** (the app is registered under it; managed later at https://www.pathofexile.com/my-account/applications)
- [ ] **Contact email** (also used in the User-Agent)
- [ ] **Client type:** confidential
- [ ] **Grant types:** authorization_code (with PKCE) and refresh_token
- [ ] **Redirect URIs:** `https://poe2filters.com/oauth/callback`
- [ ] **Scopes:** `account:profile`, `account:item_filter`
- [ ] Your safeguards list (in the email below)
- [ ] **Reviewer tester code:** the site is a private beta, so GGG needs a code to see past the
      "Private beta" page. Make one just for them (in `cloud/`): `npm run tester-code -- ggg-review`.
      Put it in the email (below). Remove it after approval: `npm run tester-code -- --remove ggg-review`.
- [ ] Rough expected user numbers, and how many API calls per user per release (≈ 1 list + 1 update per selected filter)

## 3. Email / application text

> **Subject:** OAuth application request – <AppName> (free PoE2 item filter sync)
>
> Hi GGG team,
>
> I'm `<your name>` (PoE account: <account name>). I'd like to register a confidential OAuth client for <AppName>, a free website and companion desktop app that keeps the base filter up to date on players' accounts, including for console players.
>
> - Website: https://poe2filters.com (privacy: https://poe2filters.com/privacy)
> - The site is in a private beta while I wait for approval. Reviewer access code: `<REVIEWER CODE>`
>   (enter it on the "Private beta" page, or in the desktop app's Cloud Sync panel). Until you approve
>   the app, "Connect Path of Exile" uses a clearly labeled practice sign-in and a simulated API,
>   so you can try the whole flow; nothing touches your servers.
> - Source: <GitHub link>
> - Client type: confidential (all API calls are made server-side; the desktop app never contacts your API and contains no credentials)
> - Grants: authorization_code with PKCE, refresh_token
> - Redirect URI: https://poe2filters.com/oauth/callback
> - Scopes: account:profile, account:item_filter
>
> **How it uses the API**
> - It calls the item-filter endpoints only when the rules change a new version, or when a player changes their selection or clicks "Sync now" (limited to once per 10 minutes). There's no polling.
> - Per player and release: one list call, then one update per selected filter. It updates existing filters by ID and never creates duplicates.
> - It never makes filters public.
> - All requests go through one global throttle that follows your rate-limit headers and Retry-After. Sync work is queued and spread out, and expired tokens are never used.
> - Tokens are encrypted at rest and deleted when a player disconnects or their access expires. Players never share their password with us.
> - It uses the required User-Agent and shows your third-party notice. It's free, with no monetization.
>
> **Questions**
> 1. What is the maximum number of item filters per PoE2 account, and is there a maximum filter size or name length?
> 2. What request rate is acceptable for item-filter updates on a confidential client? If the user base grows, how should I request higher limits?
> 3. Is anything in this design you'd like changed?
>
> I see new applications are currently paused, so please consider this when you reopen. I'm happy to provide anything else you need.
>
> Thanks,
> Mohamed Moheyeldin
> <email>

## 4. After approval

1. Add `GGG_CLIENT_ID` to `wrangler.jsonc` vars, set `GGG_DEMO` to `"off"`, and run `npx wrangler secret put GGG_CLIENT_SECRET`. **Never** put the secret anywhere else.
2. Push (deploys poe2filters.com; the tester gate stays on), connect your own account, and run the real-account tests (spec §10): filter cap, size, name rules, 202 behavior, real rate-limit headers. Write the results in `docs/api-notes.md` and set `ACCOUNT_FILTER_CAP_DEFAULT`.
3. Start with `max_concurrency: 1`. Raise throughput only after you see real headers, or after GGG gives you higher limits.
4. Launch small (friends, a subreddit post), then watch 429s, the DLQ and errors for a week before announcing widely.
5. **Scaling:** before you pass a few thousand users, email GGG with real numbers (users, calls per release, peak rate) and ask for a limit increase. Never try to get around limits with multiple clients. That breaks the one-product rule.
6. Keep an eye on the developer changelog for API changes.
