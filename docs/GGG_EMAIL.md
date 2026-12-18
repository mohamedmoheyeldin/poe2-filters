# Email to Grinding Gear Games: OAuth application request

Ready to send. Before sending, fill in the three `<…>` fields, and make a reviewer code with
`cd cloud && npm run tester-code -- ggg-review` (remove it after approval with `--remove ggg-review`).

**To:** the address on https://www.pathofexile.com/developer/docs ("Getting Started"). It has been
`oauth@grindinggear.com`; check the page first, since registration is currently paused.

**Subject:** OAuth application request: PoE2 Filters (free item filter sync for PoE2)

---

Hi Grinding Gear Games team,

My name is `<your name>`, and I play Path of Exile 2 as `<your PoE account name, e.g. Name#1234>`. I'd like to
register a **confidential OAuth client** for **PoE2 Filters**, a free fan project that keeps the base's PoE2 loot
filters up to date for players, including on Xbox and PlayStation.

**What it is**

- **Website:** https://poe2filters.com (privacy policy: https://poe2filters.com/privacy, terms: https://poe2filters.com/terms)
- **Source code:** https://github.com/mohamedmoheyeldin/poe2-filters (open source)
- **What it does:** a player signs in with their Path of Exile account, picks base filters styles and strictness
  levels, and the service keeps those filters on their account up to date whenever the rules change a new
  version. There's also a desktop app that installs the filters in the local filter folder. The desktop app never
  calls your API and contains no credentials; only the server does.
- **Free for everyone, forever:** every filter, style and strictness level, with no paid tiers, no ads and no
  monetization of any kind.

**Registration details**

- Client type: **confidential** (all API calls are made server-side, on Cloudflare Workers)
- Grant types: **authorization_code** (with PKCE, S256) and **refresh_token**
- Scopes: **account:profile**, **account:item_filter**
- Redirect URI: **https://poe2filters.com/oauth/callback**
- User-Agent: `OAuth <client_id>/1.0.0 (contact: <your contact email>)`

**How it uses the API (designed to be gentle on your servers)**

- It calls the item filter endpoints only when there's real work: when the rules change a new filter version,
  when a player changes their selection, or when they click "Sync now" (limited to once per 10 minutes).
  It never polls.
- Per player and release: one `GET /item-filter`, then one `POST /item-filter/<id>` per selected filter, and only
  for filters whose content actually changed. Filters are updated by ID and never duplicated; a same-name PoE2
  filter is reused instead of creating a second one.
- Filters are always created with `public: false` and are never made public. Nothing is ever deleted.
- Every request goes through one global throttle that follows the `X-Rate-Limit-*` headers and `Retry-After`.
  On a 429 it backs off; on a 401 it stops and asks the player to reconnect. It never uses a token it knows
  is expired.
- Tokens are encrypted at rest (AES-GCM), refresh tokens stay server-side, and everything is deleted when a player
  disconnects (or 30 days after their sign-in expires).
- The third-party notice is on every page: "This site is fan-made and not affiliated with Grinding Gear Games in
  any way." No GGG logos are used.

**For your review**

While I wait for approval, the site runs in a private beta with a **practice sign-in and a simulated API**, so you
can try the whole flow without touching your servers. Reviewer access code: **`<reviewer code>`** (enter it on
the "Private beta" page at https://poe2filters.com, or in the desktop app's Cloud Sync panel).

**Questions**

1. What is the maximum number of item filters per PoE2 account, and is there a maximum filter size or
   `filter_name` length?
2. What request rate is acceptable for item filter updates on a confidential client, and how should I ask for
   higher limits if the player base grows?
3. Is there anything in this design you'd like me to change?

I love Path of Exile 2 and built this so more players can enjoy the game fully with good, current filters, without
extra load on your side. Thank you for your time, and for the game.

Best regards,
Mohamed Moheyeldin
`<your contact email>`
https://poe2filters.com
