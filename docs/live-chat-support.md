# Restore Live Chat access

Live Chat strikes are recorded against the signed-in account in each game's Supabase project. Scripted play stays available. A suspended player can send a screenshot of the conversation to support@kolequant.xyz. Verify the player's account in the project for the game they report before resetting the strikes.

In that project's SQL Editor, look up the account using the email in the support case. For Apple accounts, use the relay email shown in Supabase Auth if applicable.

```sql
select id, email from auth.users where lower(email) = lower('<account email>');
```

Use the matching account UUID.

```sql
select public.restore_live_chat_access('<account UUID>'::uuid);
```

A result of `true` confirms the reset. A result of `false` means the account has no outstanding strikes. The player can reopen Social or restart the app to refresh Live Chat availability. No new season or player profile is required.

Apply the Live Chat safety migration in each game's project before deploying its updated Edge Function. Players cannot call the restore function. The moderation ledger retains fingerprints and decisions for retry handling.

## Betrayals Live Chat release

Apply the reply recovery and promotional grant migrations to the Betrayals Supabase project before deploying the `betrayals-live` Edge Function. Keep the existing purchase verification credentials. Check the hosted status and complete a real receipt recovery before promoting a new client. Generated replies can be retrieved for one hour after admission through the same authenticated request. New admissions clear expired reply content. The ledger keeps request metadata and does not store the submitted text.

For promotional use, set `LIVE_OPENAI_PROMO_API_KEY` and/or `LIVE_GEMINI_PROMO_API_KEY` to credentials for the approved Betrayals funding. An OpenAI key can also come from `OPENAI_API_KEY` when `LIVE_OPENAI_SUBSCRIPTION_FALLBACK=true`. The OpenAI grant names the funded project, which the gateway sends on every request. The project owner inserts the approved provider, project ID, amount in millionths of a euro, and end time into `public.betrayals_live_promo_grants` in the Betrayals project. Reserve a separate amount of verified credit for this game if both games bill the same provider account. Keep existing usage when updating a grant. A paused or expired grant stops new requests on its route.

The existing `BETRAYALS_GEMINI_API_KEY` can stay available only when the owner has confirmed it belongs to a free-tier project and sets `BETRAYALS_LIVE_FREE_GEMINI=true`. Leave this unset for promotional-only routing. In that mode, a funded provider grant is required before switching traffic to the new gateway.

To enable bonus replies, add the app's live rewarded ad units' numeric IDs to `LIVE_CHAT_REWARDED_AD_UNITS`. In AdMob, point their server-side verification callbacks at the Betrayals project's `/functions/v1/betrayals-live/admob-reward`. Use `verify:betrayals` as the test custom data when setting up the URL. The gateway acknowledges Google's signed setup check with zero replies credited. Live callbacks verify the player's claim and can reach the function without a player session. Confirm the ad completion adds three replies only once, shares the five-ad allowance, and respects the 90-reply UTC limit. Demo units can test Energy on device. Bonus replies require a verified live unit.
