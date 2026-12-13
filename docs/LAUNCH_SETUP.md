# Travel Compass: beta and commercial launch

This update modifies the existing application. It does not activate subscriptions, charge customers, buy travel, accept partner agreements or provision paid hosting.

## What the customer sees

- HTML references release-versioned JavaScript and CSS, so a page reload loads the current deployment instead of reusing the previous release’s five-minute asset cache.

- Itinerary source links distinguish curated research from page retrieval. Curated Prague dates show the actual 10 December 2026 check date. They expire after seven days; expired event dates are not injected into newly generated plans. Previously saved plans remain visible with recheck labels.
- **Recheck official event sources** attempts the official Prague event page. Only named structured Event records with valid overlapping dates qualify; a page mentioning the year alone does not. Missing or unsupported structured data keeps the curated check date unchanged. Results cache for at most 24 hours in the running process; failed checks are throttled for 15 minutes. This is not a worldwide events feed. Strasbourg keeps its existing official-source adapter.
- Transport saves operator quotes with a public source URL, party, currency, route, time and check timestamp. Quotes expire after 24 hours and may change sooner. They are never transferred to a different journey. Car costs remain explicit per-leg assumptions. Selecting rental car excludes own-car estimates from ranking.
- Rental trips have origin collection in Book everything, no required flights and no duplicate destination rental. Pretrip reminders include collection, licence, card/deposit, insurance and cross-border checks.
- Public `/privacy`, `/terms`, `/support` and `/help` explain the beta, data handling, provider handoff and limitations. The operator/contact fields are deliberately not invented.

## Independent scheduling

The existing free Render web process still sleeps. This code cannot promise timely reminders on that plan.

An independent worker entry point already exists: `npm run start:worker`. This update gives it a separate heartbeat, caps heartbeat idle checks at 60 seconds when enabled, and displays its last observation in Admin → Commercial launch checklist.

To deploy independently, use an always-running worker or an appropriate machine you operate. Share the existing database, encryption key and required provider credentials securely; do not generate a different encryption key. Set `RUN_WORKER_IN_PROCESS=false` on the web process, `INDEPENDENT_WORKER_ENABLED=true` on both processes, and run `npm run start:worker` on the worker. Keep the existing default in-process worker until the separate worker is confirmed healthy. If running both temporarily, PostgreSQL claims prevent simultaneous claim of the same job. Two web processes are not evidence of independence: the worker entry point sets its process role explicitly.

A fresh independent heartbeat is a configuration check, not an uptime SLA or delivery receipt. The checkout gate refuses new orders if its heartbeat is over five minutes old. Test a real opted-in reminder, including restart and downtime recovery, before offering timed notifications. Do not use an uptime-ping trick as an exact-time delivery guarantee.

## Commercial providers and policies

1. Set `OPERATOR_NAME`, `OPERATOR_ADDRESS`, `SUPPORT_EMAIL`. These are public business details.
2. Review the public privacy/service information for your real business and provider arrangements, then set `POLICIES_APPROVED=true`. Supply your `REFUND_POLICY` before offering paid reviews. This flag is an operator attestation, not legal certification.
3. Obtain appropriate commercial weather access and set `OPEN_METEO_API_KEY`. Current and historical/climate access may require different plan entitlements; confirm yours. Commercial mode prevents the non-commercial free weather, timezone and geocoding fallbacks. Licensed geocoding uses the customer endpoint.
4. Configure and verify real transactional email. Set `EMAIL_LOG_ONLY=false`.
5. Set `COMMERCIAL_MODE=true` when operating commercially. This disables personal CallMeBot even if `CALLMEBOT_ENABLED=true`. Use the existing official WhatsApp adapter with approved templates or Telegram. Test actual receipt; don't equate gateway acceptance with delivery.
6. Google sign-in and Gmail use the website's own OAuth project. Complete applicable Google verification and test customer connection/revocation. ChatGPT's Gmail connection does not authorize customers in this app.
7. Run authenticated live flight/stay searches, reprice and seller handoff. No new automatic train/rental quote inventory was introduced.

## Optional human-reviewed plan orders

Basic planning remains free. This release adds one optional human-written itinerary review per trip, not a subscription or automated premium entitlement to travel inventory.

Leave `COMMERCE_ENABLED=false` until operationally ready. To configure Stripe, set `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_LIVE_MODE=false` for test keys and `REVIEW_PRICE_CENTS` (default 1500 EUR cents, explicit one-time review price). Register `/api/webhooks/stripe` for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, and `charge.refunded`. Test first, then separately configure live keys and live mode. No card data passes through Travel Compass.

Checkout is gated by commercial mode, operator identity, reviewed policies/refunds, licensed weather, real email and an independent worker heartbeat. The server fixes the price; requests cannot supply an amount. Repeat clicks reuse a persisted order and Stripe idempotency key. A return URL never marks payment complete. Signed webhooks re-fetch Checkout and the payment intent, verify amount/currency/mode, then grant paid status. Duplicates preserve delivered status. A refund revokes the review status; late completion cannot restore it. Refunds themselves are processed in Stripe, not initiated by this code.

Customer `/review` lists their orders and delivered written notes. Admin → Paid reviews lists paid orders, lets the reviewer read the paid trip itinerary and deliver a note. Private reservations and inbox access are not exposed by the reviewer endpoint. The business must actually staff and fulfil reviews and publish the delivery timing and refund terms. Account deletion detaches financial records and clears review notes and checkout links; exports include the customer's orders and saved quotes. Determine your financial retention requirements before live trading.

Subscriptions, usage-based premium plans, automated tax filing and payment-dispute handling are not implemented. Do not advertise them.

## Affiliate links

After partner approval, set `BOOKING_PARTNER_URL` and/or `VIATOR_PARTNER_URL` to your own approved HTTPS partner links on the corresponding provider domain. Arbitrary domains and embedded credentials are rejected. If your network requires a different tracking domain, add a reviewed adapter; don't bypass the allowlist. Never copy a sample affiliate identifier from documentation.

About & support shows configured links only when the commercial checklist passes, with a commission disclosure. Redirects count aggregate outbound clicks, without user identity or IP. They do not prove bookings, commission or payment. Confirm conversions and payouts in the partner's reports. Rankings do not use commissions. No affiliate registration has been performed.

## Acceptance coverage

`test/integration/journey-acceptance.test.ts` exercises rental road trip, rail trip and flight with two stays. It covers accounts, persisted preferences, transport lookup, every hotel night, selected offers, repricing/handoff, named sourced itinerary entries, protected arrival timing, finalization once, day-before/daily message content with Maps links, calendar alarms and ownership.

`test/integration/launch-commerce.test.ts` exercises quote persistence/expiry/context separation, commercial gates, ownership, idempotent checkout, signed payment verification, fulfillment, refunds and stale-worker rejection. Unit tests cover source expiry, official structured-event parsing, licensed geocoding and signature replay rejection.

These are synthetic provider contracts and a disposable PostgreSQL database. They are not real reservations, inbox connections, payment transactions or WhatsApp receipts. Never run the integration harness against production: it drops the test database's public schema.

## Validation on 13 December 2026

Strict TypeScript and web bundle build passed. Full suite: **139 passed, zero failed, zero skipped**, including all three journey acceptance flows and commercial/quote/payment regression tests. Travel provider, Stripe and message responses were simulated; no money moved and no travel was purchased.

| Scenario | Verified application behavior |
| --- | --- |
| Rental road trip, Brussels–Paris, three travellers | Origin collection; no flights or duplicate rental; stay nights; road arrival block; rental-specific briefing; finalization once; pretrip/daily Maps; calendar |
| Rail trip, Brussels–Paris, two travellers | Returned route/fare; saved rail preference; stay nights; provisional rail timing; no flight requirement; finalization and Maps reminders |
| Open-jaw flight, Brussels–Barcelona / Lisbon–Brussels | Selected flight and reprice; hosted checkout handoff; two stays with six nights; seven itinerary days; arrival bounds use selected flight times; unconfirmed airline check-in remains explicit; finalization and Maps reminders |

Incomplete venue coverage remains explicitly incomplete, rather than passing a fabricated complete-plan check. Booking handoffs are not provider-confirmed reservations. Production Gmail import, actual Stripe transactions and actual WhatsApp receipt are not claimed from these tests.
