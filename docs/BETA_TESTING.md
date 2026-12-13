# Free private beta: finish and verify

Basic planning remains non-commercial, payments and affiliate revenue off. No new hosting plan, paid API, Google project or Telegram bot was purchased or created by this change.

## Deployment notifications

Render manages automatic deployment from main. `.github/workflows/deploy.yaml` is now a manual fallback only. Missing `RENDER_DEPLOY_HOOK` causes a documented skip, not a false deployment success or a failed push run. Old failed emails/runs remain historical. Verify Render's final live status after any code update; an auto-deploy setting alone does not prove a particular push deployed.

## Public live checks

Run `npm run check:beta`. It checks the deployed readiness and city dropdowns for Brussels, Paris and Prague, free non-commercial weather, named Strasbourg venues and disabled commercial features. The weather and venue checks use this local machine's network; city and readiness checks use the deployed server. These spend no SerpApi searches, send no messages and buy nothing. They must not be presented as complete authenticated customer tests.

## Real flight/hotel checks

Sign in to the website with your own existing admin account, then Admin → Run self-test. Select one flight and one hotel search, leaving test email off unless you want an email to your own address. This spends the existing SerpApi allowance; stop if the allowance is exhausted. Check the named service results and the remaining monthly usage.

Next create separate test trips for a road journey, rail journey and flight with two stays. Choose future dates. Compare outbound and return, verify stay coverage, generate the itinerary, inspect every day's missing items and source dates, and open the provider handoffs. Stop before payment. An unavailable train fare remains unavailable unless the operator supplies a dated quote; do not insert mock prices into a real trip.

## Gmail (not yet configured on the website)

The Render service currently has no GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET configured. ChatGPT's Gmail connector does not supply these to Travel Compass.

Create a Google Cloud OAuth web client and enable Gmail API. Use testing audience and add your designated test email. Set the authorized redirect to `https://travel-compass-3iji.onrender.com/api/oauth/google/callback`. Store GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Render Environment, never in the repo or chat. Connect Gmail in the website, approve the read-only request, then test import, correction, deduplication and disconnect. Google may impose testing-mode user/token limitations. Public production verification is separate; testing is not a bypass.

## Test reminders

For the existing personal WhatsApp path, connect your own CallMeBot number/key through the app and complete verification/opt-in. Personal-use restrictions apply. The test must target your own verified channel. Gateway acceptance is not evidence that your phone received it.

Alternatively create a Telegram bot through the official BotFather, store TELEGRAM_BOT_TOKEN and TELEGRAM_BOT_USERNAME in Render, and keep TELEGRAM_MODE=webhook. The website registers its webhook at startup. Connect the bot in Reminders and explicitly opt in. Never paste the bot token into chat. Telegram was not configured on the service when this checklist was written.

Generate a test itinerary and finalize it. Confirm the one-time message actually arrives and its Maps link opens. Test pretrip/daily delivery at a chosen near-term time, then change the itinerary and check rescheduling, repeated finalization and opt-out. Never mark actual receipt verified based solely on a successful provider response.

## Run the worker on your Mac without new hosting

Requires Node 22.18+ and the current GitHub checkout. Use a private `.env.worker` in the project root (gitignored):

```
DATABASE_URL=<same existing Neon connection from Render>
TOKEN_ENCRYPTION_KEY=<exact existing encryption key from Render>
APP_URL=https://travel-compass-3iji.onrender.com
NODE_ENV=production
DB_POOL_SIZE=3
WORKER_IDLE_MAX_SECONDS=60
TELEGRAM_MODE=webhook
```

Add the matching messaging provider credentials for the reminder channels used by your private beta testers. The Mac launcher processes only notify.send and notify.reschedule, leaving search, planning and Gmail jobs to the web process. This avoids claiming searches without their provider credentials. It still processes the shared reminder queue, so configure every channel your beta users have enabled. Never rotate TOKEN_ENCRYPTION_KEY to configure the worker; existing encrypted records need the original value.

Run `chmod 600 .env.worker`, then `npm run start:beta-worker`. Keep the Mac powered and connected. On macOS, caffeinate prevents idle system sleep while the command runs; closing the lid or losing network can still interrupt work. Ctrl-C stops it. The launcher forces non-commercial mode and disables commerce.

Keep the existing web worker until the separate worker is confirmed healthy. PostgreSQL job claims prevent both processes claiming the same queued job concurrently, but exactly-once receipt across external provider failures is not guaranteed. To use the Mac as sole worker, set RUN_WORKER_IN_PROCESS=false on Render only after verification, and restore true before stopping the Mac if you need web-based processing. Admin heartbeat records support diagnostics; they do not prove always-on hosting.

## Safe test data handling

Automated deletion tests use the disposable PostgreSQL harness, never production. For real accounts, export data and inspect it first. Only delete an explicitly disposable account that you have identified and approved; never use your main account to test deletion. Third-party bookings are not cancelled by deleting a Travel Compass account.

## Remaining user-required steps

Website sign-in is needed for authenticated flight/hotel and account checks. Google OAuth credentials/consent are needed for Gmail. A connected, verified, opted-in personal channel is needed for actual reminder receipt. Credentials must be entered through their appropriate provider/dashboard interfaces. No code change can substitute for those permissions.

## Observed checks on 13 December 2026

The deployed database readiness and city dropdowns for Brussels, Paris and Prague passed. The local free weather adapter returned a forecast, and the local named-venue adapter returned Strasbourg Cathedral, Musée de l'Oeuvre Notre Dame and Maison Kammerzell through the available source path. An initial diagnostic query omitted the location preposition required by the travel-guide fallback; the check now uses the same `top sights in Strasbourg` query as the planner. These results do not prove every future venue request succeeds.

The deployed service confirmed commercial mode, paid reviews and affiliate links disabled. See BETA_CHECK_RESULTS.json for the scoped observations. Google OAuth credentials and Telegram bot credentials were absent from the Render service's own environment-key inventory; linked environment groups were not inspected.

Validation for this update: strict build and full 140-test suite passed. The reminder-only queue restriction and filtered idle scheduling were also checked in an additional focused PostgreSQL run. The manual workflow's missing-hook branch was executed with dummy output files: it records a skip and exits without failure. No paid resources were enabled.
