# Tars ID & Invite Friends

Open the **Invite** tab (third tab in the sidebar). Public pages: `/u/<tarsid>` and `/join?ref=<tarsid>`.

## Setup (same Clerk ↔ Convex connection as Communities, plus two claims)

1. Do the one-time setup in `COMMUNITIES.md` (Clerk JWT template named `convex` + `CLERK_JWT_ISSUER_DOMAIN`).
2. Check that the template's claims include **`email`**, **`email_verified`** and **`picture`**
   (Clerk's built-in "Convex" template has them). `email_verified` is how the server knows an account is real.
   - If your token has no such claim, referrals would never qualify. Either add it, or run
     `npx convex env set REFERRAL_REQUIRE_VERIFIED_EMAIL false` (not recommended).
3. Deploy: `npx convex dev` (or `npx convex deploy`).

## Part A — Tars ID

| | |
|---|---|
| Format | 3–20 characters · `a-z 0-9 _` · starts with a letter · no `__` · can't end with `_` |
| Reserved | `admin`, `support`, `tars`, `tarschat`, `join`, `ref`, `api`, … plus impersonation prefixes (`tars_`, `admin_`, `support_`, `official_`, `staff_`, `mod_`). List: `convex/lib/tarsid.ts` |
| Uniqueness | case-insensitive; enforced inside a Convex transaction (no race) |
| Permanent | claimed once, never changed — referral links and QR codes depend on it |
| Editable | display name (1–50) and bio (≤ 160) |
| Privacy | *Public profile page* (anyone, even signed-out, vs. signed-in members only) · *Appear in Tars ID search* (a full ID always finds you) |
| Never exposed | email, presence, ids, referral numbers — on profiles, search results, link previews or invite pages |
| Search | prefix search on Tars ID (index range scan), max 10 results, exact match first |
| Add a person | uses the existing chat-request system. If they already asked you, adding them accepts and opens the chat |
| Sharing | profile link, QR code (decodable PNG download), native share sheet where supported, WhatsApp / Telegram / X / email |

## Part B — Invite Friends

**Link:** `https://<your-domain>/join?ref=<tarsid>` (+ QR).

**Lifecycle**

1. Visitor opens the link → landing page validates the code **on the server** and remembers it in the browser.
2. They sign up with Clerk and land in the app → the app asks the server to attribute **their own** account (`referrals.attribute`).
   The caller is taken from the verified token — there is no argument for "which user", so nobody can attribute or re-attribute
   anyone else. Attribution is written once and is immutable.
3. The friend shows up as **Registered / Getting started**.
4. The referral becomes **Active** (counts for rewards) only when the server sees *all* of: verified email · Tars ID chosen ·
   account at least `REFERRAL_MIN_ACCOUNT_AGE_MINUTES` old · at least `REFERRAL_MIN_MESSAGES` messages sent · not flagged as a duplicate/fraud.
5. Reaching a milestone grants its reward exactly once (unique per user + milestone).

**Anti-abuse**

| Protection | How |
|---|---|
| Existing users can't be "referred" | attribution only within `REFERRAL_ATTRIBUTION_WINDOW_HOURS` (24h) of account creation |
| Self-referral | own code rejected; **email aliases** (`a+x@gmail.com`, `a.b@gmail.com`, `googlemail`) are collapsed and compared with the referrer's mailbox |
| Duplicate accounts | hashed mailbox key shared with another account → rejected |
| Same browser / device | random id stored in the browser, only its SHA-256 hash is kept. Rejected if it matches the referrer, another account the referrer referred, or exceeds `REFERRAL_MAX_ACCOUNTS_PER_DEVICE` |
| Volume | max `REFERRAL_MAX_PER_DAY` attributions per referrer per day |
| Circuit breaker | `REFERRAL_REJECTED_BREAKER` rejected sign-ups in 24h pauses the referrer's link |
| No rewards for fakes | rejected referrals can never become Active; unverified email never qualifies |
| No oracle for abusers | rejection reasons are stored internally and never sent to any client; the referrer sees only "N sign-ups couldn't be counted" |

*Honest limits:* the device id is a weak signal (clearing storage defeats it) and Convex functions can't see IP addresses.
Two real people who collude and chat can still earn rewards for each other — the activity requirement, daily cap and circuit
breaker make that slow, not impossible. For stronger protection enable Clerk bot protection / phone verification.
Siblings on one shared computer referring each other will be rejected by the device rule.

**Rewards & milestones (configurable)** — edit `MILESTONES` in `convex/lib/referralConfig.ts`:

```ts
{ id: "circle-of-5", count: 5, title: "Inner Circle", description: "...", reward: { kind: "extra_communities", amount: 1 } }
```

Reward kinds: `badge` (shown on the public profile) and `extra_communities` (+N community ownership slots — enforced by `communities.create`).
Never rename or reuse an `id` after rewards were granted. New milestones are picked up automatically for people who already qualify.

Tunables (override without redeploying: `npx convex env set NAME value`):
`REFERRALS_ENABLED`, `REFERRAL_ATTRIBUTION_WINDOW_HOURS` (24), `REFERRAL_REQUIRE_VERIFIED_EMAIL` (true),
`REFERRAL_MIN_ACCOUNT_AGE_MINUTES` (10), `REFERRAL_MIN_MESSAGES` (3), `REFERRAL_MAX_PER_DAY` (20),
`REFERRAL_REJECTED_BREAKER` (10), `REFERRAL_MAX_ACCOUNTS_PER_DEVICE` (2), `IDENTITY_KEY_PEPPER` (optional secret mixed into the hashes).

## Privacy changes made along the way

* Other people's **email addresses are no longer sent to browsers** (`getAllUsers`, `searchUsers`, conversation members). The UI shows Tars IDs instead.
* The old unauthenticated `users.updateProfile` was removed; profile edits go through `profiles.updateProfile`, which only ever edits the caller.
* `users.ensureUser` refuses to create/modify an account for a different Clerk id than the signed-in caller.

## Data model (additive)

`users` + `username`, `usernameClaimedAt`, `searchable`, `profileVisibility` (index `by_username`) ·
`referrals` · `referralRewards` · `identityKeys` · indexes `messages.by_sender`, `communityMessages.by_sender`.
