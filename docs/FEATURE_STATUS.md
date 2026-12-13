# Current update — 13 December 2026

See [LAUNCH_SETUP.md](LAUNCH_SETUP.md) for the current customer behavior, commercial launch gates, optional review payments, affiliate tracking and acceptance-test coverage. Older sections below are historical and may describe superseded labels or limitations. Strict build and all 139 automated tests passed on this revision, including disposable-PostgreSQL acceptance flows for rental, rail and flight with two stays. These use simulated providers. No commercial accounts or new paid hosting were activated.

# Feature status

Status updated 2026-12-02. Current audit: [REVIEW_2026-12-02.md](REVIEW_2026-12-02.md).

The public Render dashboard, readiness endpoint and Belgian holiday-window endpoint were observed working. The holiday response exposed a bank-only holiday filtering bug, fixed in this revision and awaiting deployment. The GitHub base inspected was `c764d37`. Authenticated production provider checks and real message delivery have not been independently verified in this session. Earlier implementation notes below describe local test coverage, not live proof.

New in this revision: ocean/indigo/coral design, richer daily guide (routes, carry list, cost notes, tomorrow preview), My Maps CSV, UTC calendar export with per-event alarms, optional hotel self-test and Telegram identity check, and truthful diagnostics/delivery labels. No new application dependencies or paid subscriptions.

Categories:

- **Tested locally** — implemented and covered by automated tests against PostgreSQL with mocked providers.
- **Verified live** — configured and confirmed against the real provider. Only the public checks explicitly listed above were verified in this session; provider transactions require authenticated checks.
- **Awaiting credentials** — implemented adapter; needs keys and a live check.
- **Not implemented**
- **Blocked** — needs a provider capability or business approval the code cannot supply.

The admin page (`/admin`) shows the same information at runtime and marks an integration "verified live" only after this deployment records a successful call.

## Transport explanations and fair comparison — 2026-12-03

Incomplete mode prices no longer produce an overall best-price suggestion. Lowest known quote is clearly scoped to available prices; fastest compares duration. A single priced mode does not imply it is the best way to travel. Train/bus headings now describe the journey and keep walking segments in route details; the transport cache schema changes so earlier headings are not reused.

The Transport tab now has step-by-step guidance, explicit own-car/rental-car choice, a positive rental-charge requirement when renting, validation and a cost breakdown. A confirmed estimate is required; changing legs clears confirmation to avoid silently reusing one leg's costs. Users can enter a checked operator group quote for missing fares, labelled as user-entered and not verified. These quotes remain on the current page only and clear when the journey changes. No new automatic railway or rental quote feed was added.

A public How to use page at /help covers accounts, destination dropdowns, transport comparison, car costs, itinerary generation, booking confirmations, reminders, Maps links and troubleshooting. Operator links in cards now have proper spacing. Strict build and all 127 automated tests passed, including incomplete-price ranking and walking-segment titles.

## Context-aware planning update — 2026-12-02

A Smart trip briefing is shown directly above the itinerary. Regional mainland Central-European journeys consider party size: car is flagged for group comparison, and rail for smaller parties. This is provisional geography-based advice, not a proof of road availability or cheapest rental. Saved transport mode and departure/return times persist in PostgreSQL and affect itinerary travel blocks, booking checklist and reminder content. Ground trips no longer require a selected flight or airport transfer. New regional trip ideas skip automatic flight searches when ground travel is suggested.

Rental pickup search is explicit and uses one request from the existing SerpApi allowance, cached for 30 minutes. It returns nearby named branches, addresses, map directions, ratings and regular hours, sorted by distance. Dated rental prices, cross-border permission, deposits, insurance, licence eligibility and holiday hours must be confirmed at the rental provider. No new paid service was enabled.

Seasonal context uses trip dates and hemisphere. Strasbourg has a runtime official-source adapter: market dates and Christmas Eve/Day closure statements must match the travel year before an event is scheduled. Market visits use an already researched cathedral venue and independently checked official market-location text. No market visit is added on 25 December; the 24th is capped at 18:00. Other destinations currently receive seasonal research prompts and links, not a universally verified event calendar. Optional hiking failures no longer mark an otherwise usable city plan incomplete. Historical climate statistics do not cancel outdoor activities as though they were actual forecasts.

Validation: strict build and 124 tests passed, including a three-person Strasbourg car trip, persisted preference, Christmas scheduling/closure, origin rental checklist and ground-transport reminder content. A live official-source check confirmed the current Strasbourg adapter. Live rental branch inventory and the customer's authenticated regenerated trip have not been independently checked.

## Itinerary recovery fix — 2026-12-02

Production venue-source failures stopped Strasbourg and Prague generation. The default Overpass instance is now Private.coffee; requests are bounded and can fail over to another public instance. When map requests fail, named and geolocated Wikivoyage listings provide a cached, attributed fallback without using an AI model to invent venues. Listing hours, prices, dietary suitability and trail status remain unconfirmed unless the source explicitly supports them. Source retrieval is current; community listing edits can be older and are labelled. Live local Strasbourg checks returned the cathedral, Palais des Rohan, Barrage Vauban and other named listings.

Research categories now fail independently: available venues can form an incomplete new itinerary while missing categories are shown explicitly. Complete saved days survive partial research outages. The itinerary and retry controls appear above the route editor, and starting generation immediately displays its running state. Build and 119 automated tests passed, including map failover, travel-guide parsing, source caching and partial-generation recovery. The customer's failed trip still needs Retry venue research; no authenticated production regeneration was performed in this check.

## City suggestions fix — 2026-12-02

Production Photon search failures were confirmed in Render logs. City lookup now falls back to Open-Meteo's GeoNames geocoding, with source coordinates, country and time zone; nearby airports remain based on OurAirports. Airport download and time-zone requests are bounded, and exact IATA searches skip unnecessary city lookup. The dropdown shows loading, no-results and failure messages, discards stale responses, and clears stale selections on edits. Strict build and all 114 tests pass. A real-provider local search returned Brussels, Belgium and other disambiguated Brussels matches when Photon timed out. No new keys or paid services were enabled. Free public provider terms and availability still apply.

## Transport and reminders update — 2026-12-02

- Transport compares date-specific flights, train, bus and driving routes for outbound, inter-stop and return legs. Searches use the configured SerpApi allowance and a 30-minute cache. Transit fares are indicative, not confirmed ticket inventory. Driving cost requires the traveller's explicit fuel, parking, toll and rental assumptions; no live car-rental quote is claimed. Missing fares and different currencies are excluded from cheapest-price ranking.
- Finalize plan schedules a one-time confirmation on connected, verified, opted-in CallMeBot or Telegram channels. It does not purchase bookings. Pre-trip and daily messages include complete Google Maps route links plus the full itinerary link; long routes link to their first section with remaining sections in the app.
- Trip cancellation cancels pending reminders. Re-enabling reminders recreates cancelled jobs correctly. Repeated finalization does not resend a successful confirmation.
- Build and all 113 automated tests pass, including PostgreSQL-backed scheduling and mocked gateway checks. Real WhatsApp receipt has not been verified. CallMeBot gateway acceptance is labelled sent, not delivered. The free Render instance can sleep and delay scheduled jobs; exact-time delivery is not guaranteed.
- Brevo verification and password-reset emails were confirmed in the account inbox during this session; the older awaiting-credentials rows below are historical implementation notes.

## Accounts and data

| Feature | Status |
|---|---|
| Registration, verified email, login, logout, password recovery, session revocation on reset | Tested locally |
| Google sign-in (OIDC + PKCE) | Awaiting credentials (`GOOGLE_CLIENT_ID/SECRET`); token exchange not tested end-to-end |
| Transactional email (Brevo free 300/day, or Resend) | Brevo request format tested with a simulated API; awaiting `BREVO_API_KEY` for a live send |
| Public dashboard (no sign-in): city search, holiday windows, nearby airports | Tested locally (API + headless browser) |
| Admin self-test of all live services from the deployed server; failures name the service and the setting to fix | Tested locally with simulated services; run it on Render to verify live |
| Suggest destinations (trip form) | Uses Google Travel Explore (1 search, all nearby airports, no AI) when SerpApi is set; AI + live checks only as fallback |
| Profile: home city, airports, time zone, currency, diet, allergies, budget, pace, interests, hiking, room preference, wake/prep times | Tested locally |
| Server-enforced per-customer data separation | Tested locally (two-user test across trips, searches, offers, reservations, admin) |
| Account export (JSON) and deletion (with Gmail revocation and job cancellation) | Tested locally |
| CSRF tokens, origin checks, rate limits, AI daily budgets | Tested locally (CSRF/origin); rate-limit and budget code paths implemented, not load-tested |

## Planning

| Feature | Status |
|---|---|
| Searchable worldwide city/airport dropdowns, "use my location" nearby airports | Awaiting credentials (Duffel places); UI tested with mocks |
| Destination ideas (AI) verified against live flights, stays and weather; unverifiable suggestions dropped | Tested locally / awaiting credentials |
| Forecast vs historical climate, labelled separately | Tested locally (labels); Open-Meteo awaiting live check |
| Flight offers with flight numbers, local times, duration, layovers, bags, conditions, price, quote time, expiry | Tested locally / awaiting `DUFFEL_ACCESS_TOKEN` |
| Recommended / lowest-price / more-convenient ranking incl. bags, transfers, timing | Tested locally |
| Flexible dates ±1–3 with independent outbound/return shifts, complete-cost comparison, coverage report | Tested locally |
| Multi-stop accommodation covering every night; gap/overlap detection; dorm vs private | Tested locally |
| Duffel Stays | Blocked until Duffel approves Stays access, then awaiting credentials |
| Booking.com Demand API | Blocked (affiliate partnership); field mapping must be validated in sandbox |
| Airbnb live inventory | Blocked — no authorised API; shown only as a labelled external search link |
| Named venues with address, hours, price provenance, map/website links, sources, retrieval time | Tested locally / awaiting `GOOGLE_MAPS_API_KEY` |
| Vegetarian dish verification (no name-only claims; stock/sauce risks flagged) | Tested locally |
| Hikes with facts only from cited sources; weather/daylight swaps to indoor alternatives | Tested locally / awaiting `BRAVE_SEARCH_API_KEY` |
| AI selection & explanations with prompt-injection hygiene; deterministic fallback without AI | Tested locally / awaiting `ANTHROPIC_API_KEY` |
| Day-by-day itinerary incl. arrival/departure days, real flight times, time zones/DST, buffers | Tested locally |
| Replace venue, move activity, change pace, regenerate one day | Tested locally (move, pace, single-day regenerate); replace uses the same path |
| Autosave with conflict detection | Tested locally |
| Live traffic transfer times (Google Routes) | Awaiting credentials; falls back to labelled planning assumptions |
| Inter-city transport (trains/buses between stops) | No prices; prefilled Rome2Rio links in "Book everything" |
| Trip ideas: holiday/long-weekend windows (Nager.Date) × cheapest destinations (SerpApi Google Travel Explore) × weather | Tested locally with simulated Nager/SerpApi responses; awaiting live check |
| All airports within 150 km searched in ONE Google Flights search; transfer cost to each airport included in ranking | Tested locally with simulated SerpApi |
| Choose an idea → trip created → flights, stays and itinerary searches start automatically | Tested locally |
| "Book everything" checklist: flights, stays, hostels/Airbnb links, car rental links, transport, tickets, extras; booked items tracked | Tested locally. Car rental and Airbnb/hostel-site prices are **not** loaded (no free price API) — links only |

## Bookings, Gmail, reminders

| Feature | Status |
|---|---|
| Select → reprice → traveller details (encrypted) → explicit acknowledgement → handoff | Tested locally |
| Expired fare / price increase handling | Tested locally |
| Duffel Links hosted checkout handoff and provider-verified completion | Awaiting credentials + Duffel Links/Payments enablement. Limitation: the hosted page does not pre-select our offer; the customer re-selects the shown flight numbers |
| Booking for exactly the selected Duffel offer with in-app card component | **Not implemented** |
| Reservation organiser, manual entries, review/correct, customer-confirmed check-in | Tested locally |
| Gmail OAuth (read-only), extraction, dedupe, trip association, disconnect + revoke | Tested locally with simulated Google APIs; blocked for public launch until Google restricted-scope verification + CASA |
| WhatsApp verification, opt-in, scheduled pre-trip and daily messages, retries, duplicate protection, signed delivery webhooks, STOP opt-out | Tested locally with mocked Meta API; awaiting credentials, Meta business verification and approved templates |
| Admin: readiness, usage/cost, notification failures, errors, health | Tested locally (readiness, health) |

## Free provider stack (added 2026-11-04)

All of these are implemented and tested locally against simulated network responses in the documented formats (`test/unit/free-adapters.test.ts`, `test/integration/free-stack.test.ts`). **Provider transactions have not been independently verified live in this session.** The public app and holiday response were inspected separately. Run `npm run check:integrations` after setup.

| Feature | Status |
|---|---|
| Google Flights results via SerpApi: round trip and open-jaw, multiple origin airports, local→UTC times, layovers, ranking, repricing by re-search | Tested locally / awaiting `SERPAPI_API_KEY` |
| Seller handoff via Google booking options (POST to google.com only; other URLs dropped), fallback to the Google Flights results page | Tested locally. The `booking_options` field names come from SerpApi's examples and must be confirmed with a live search |
| Google Hotels via SerpApi: totals, taxes where shown, rating, free-cancellation hint, nightly-rate estimates labelled | Tested locally / awaiting key |
| Free monthly allowance guard (stops before calling SerpApi) | Tested locally |
| City and airport search: Photon + OurAirports + Open-Meteo time zones | Tested locally (dataset downloads on first use) |
| OpenStreetMap venues, `diet:vegetarian/vegan` tags, opening-hours conversion (unknown when unparseable), hiking routes as citable facts | Tested locally |
| Wikivoyage/Wikipedia research (Eat/See/Do sections first) | Tested locally |
| OpenAI-compatible AI (Groq, Ollama, OpenRouter…), JSON-mode fallback | Tested locally / awaiting `AI_BASE_URL` (+ key for Groq) |
| Telegram reminders: deep-link connect, explicit opt-in, scheduled delivery, `/stop`, polling or signed webhook | Tested locally / awaiting `TELEGRAM_BOT_TOKEN` |
| Log-only email for personal self-hosting | Tested locally |
| Bookable checkout for exactly the chosen fare on the free stack | **Blocked** — no free booking API; the customer books with the seller Google lists |
| Gemini free tier | **Blocked** for users in the EEA by Google's terms (use Groq or Ollama instead) |

## Free WhatsApp and free hosting (added 2026-11-09)

| Feature | Status |
|---|---|
| WhatsApp reminders via CallMeBot (free, personal, own number only): encrypted key, code verification, scheduled briefing marked "sent" (no receipts) | Tested locally with simulated CallMeBot responses (`test/integration/callmebot.test.ts`); not verified live |
| Meta Cloud API test number (free, up to 5 verified numbers) | Supported by the existing WhatsApp adapter; its default 24-hour access token is impractical for scheduled reminders |
| Render Blueprint (`render.yaml`) + Neon free Postgres, Telegram webhook auto-registration, idle worker that sleeps until the next job is due | Implemented and the worker timing tested locally; **existing app deployed**; this revision awaits publishing access. A sleeping free web service cannot guarantee scheduled message timing |
