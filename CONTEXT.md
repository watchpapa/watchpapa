# CONTEXT.md — watchpapa.tv Codebase Reference

Monorepo for watchpapa.tv — a web app for tracking movie/TV show releases. Vite React frontend (`Frontend/`, Cloudflare Pages) + a Cloudflare Worker API (`worker/`, Hono). Content is read live from TMDB v3; only user data is stored (Supabase). For product narrative see `README.md`; for the user guides see `Documentation/tutorial.md` and `Documentation/how-to.md`; for the user-facing changelog see `Documentation/releases.md`; all other docs are indexed in `Documentation/README.md`.

---

## Tech Stack

> **2026-09 architecture change** — the TMDB content mirror is gone. Movies / shows /
> seasons / episodes / people / credits / genres are now read **live from TMDB v3**
> through a Cloudflare Worker (`worker/`), which also replaced the Express API. The
> DigitalOcean droplet, its self-hosted runner, and the ingestion scripts are
> decommissioned. User tables key on `tmdb_id`. The 15 mirror tables still exist as
> **empty scaffolding** (migration 031 `TRUNCATE`d them). See migrations 029–031 and
> the original plan (kept outside the repo, no longer on disk).

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 8, React Router 7, Tailwind CSS 4 — Cloudflare Pages (`watchpapa.tv`), Pages root dir = `Frontend/` |
| API | **Cloudflare Worker** (`worker/`), Hono 4, JS ESM. Reads TMDB v3 live with edge caching; user data via Hyperdrive → Supabase. Served at `api.watchpapa.tv` (Worker route on the proxied A record) + `watchpapa-api.dursky-k.workers.dev` |
| Worker DB access | `postgres.js` over the `HYPERDRIVE` binding (caching disabled), raw tagged-template SQL. int8 parsed as JS number. **`fetch_types:false` ⇒ array bind params are broken** — never `= ANY(${arr})`; pass a comma string + `string_to_array(${csv}, ',')::x[]` or use `IN ${sql(arr)}` (see `db.js`). |
| Frontend DB access | supabase-js directly (RLS-gated) for user tables; the Worker for all content + the few multi-table endpoints |
| Database | Supabase PostgreSQL (managed, `slflrvbmlrpwbndzhsjp`, eu-west-1). SSL required. Plan: **Free** (downgraded from Pro 2026-10-12; usage is <1% of Pro quotas; post-downgrade `npm run test:smoke` 10/10) — the Pro-only pieces we used are replaced in-repo: breached-password check → `Frontend/src/lib/pwned.js`; daily backups → `.github/workflows/db-backup.yml` (see CI/CD). Free auto-pause is avoided by the Worker's 1/min import cron querying the DB. |
| Auth | Supabase Auth — JWT bearer. Worker verifies **locally** via JWKS (`jose`, ES256) — no service-role round-trip. |
| Image CDN | TMDB CDN direct: `https://image.tmdb.org/t/p/{size}{path}`. `Frontend/src/lib/tmdbImage.js` builds URLs. Canvas/share cards go through the Worker `/api/image-proxy`. |
| Code quality (Worker) | Prettier (`worker/.prettierrc`), ESLint (`worker/eslint.config.js`), jscpd (`worker/.jscpd.json`), Husky + lint-staged + commitlint git hooks (`worker/.husky/`, installed by `npm install` in `worker/`). They cover the whole Worker, source and tests. See [Documentation/contributing.md](Documentation/contributing.md). |
| CI/CD | Cloudflare Pages git build (`watchpapa`, `production` branch) + Cloudflare Workers Builds (`watchpapa-api`, `production`, root `worker/`). `.github/workflows/deploy-worker.yml` is a manual-dispatch backup. |
| Email | Supabase Auth SMTP via Resend |
| Testing | Worker: `vitest` (`worker/test/`, `cd worker && npm test`), run in 4 timezones by CI. **Database tests** (`worker/test/db/`, 53 tests, `cd worker && npm run test:db`; needs Docker; run by the `database` job of CI): a throwaway `postgres:17` container loaded from `test/db/bootstrap.sql` (roles, `auth` stub), `baseline.sql` (the `profile` table) and real migrations; nothing touches the live project. **E2E** (`worker/test/e2e/`, `cd worker && npm run test:e2e`; root `npm run test:e2e` delegates there): Playwright against the real UI with all network mocked, shared setup in `worker/test/e2e/helpers/environment.js`; needs `cd Frontend && npx playwright install chromium`. Root (`node --test`): `npm run test:rls` (live DB, rolled-back txns), `test:unit` (`tests/unit/` — HIBP check + password-write guard), `test:backup` (`tests/backup/` — real Postgres 17 in Docker + `age`; includes a restore drill), `test:smoke` (`tests/smoke/` — live Supabase + Worker, creates and deletes one throwaway user). |

---

## Repository Layout

```
watchpapa/
├── package.json                      # root: test runners only (test:rls/unit/backup/smoke/py; test:e2e delegates to worker/)
├── worker/                           # ── Cloudflare Worker API (Hono) ──
│   ├── wrangler.jsonc                # bindings: HYPERDRIVE, RL_GLOBAL/RL_MUTATION; route api.watchpapa.tv/*
│   ├── src/
│   │   ├── index.js                 # Hono app (fetch) + scheduled() → runImportTick — CORS, rate limits, route mounts, error handlers
│   │   ├── cron.js                  # runImportTick / kickstartJob — the Cron Trigger claims import_job rows and advances them (import/advance.js); no Durable Objects on the Free plan
│   │   ├── env.js                   # parse wrangler vars → typed caps (BATCH_MAX, etc.)
│   │   ├── db.js                    # getSql(c) / getSqlFromEnv(env) / withSql(c, fn) — postgres.js over HYPERDRIVE, int8→number
│   │   ├── auth.js                  # requireAuth (jose JWKS, ES256) / requireAdmin / requireEditor
│   │   ├── audit.js                 # auditLog(action, fields=[]) middleware (no fields ⇒ records no body) + setAudit(c, {targetUserId, extra}) → executionCtx.waitUntil INSERT
│   │   ├── auditActions.js          # ACTION_GROUPS / AUDIT_ACTIONS / ACTION_SET / SOURCES — the one registry of audit_events.action values, served at GET /api/admin/audit-log/actions
│   │   ├── ratelimit.js             # RL_GLOBAL / RL_MUTATION wrappers (no-op if binding absent)
│   │   ├── time/dates.js            # pure date core (no clock, no timezone of the machine): isValidDateStr / addDays / daysBetween / isValidTimeZone / todayInZone; invalid input → RangeError
│   │   ├── insights/streaks.js      # pure computeStreaks(dates, today) → { current, longest, lastWatchedOn }
│   │   ├── insights/service.js      # getStreaks({repo, now, userId}) (timezone fallback DEFAULT_TIME_ZONE = Europe/Berlin) and getStreaksForViewer({repo, now, viewerId, profileId}) — the visibility rule: own streak always; others only if the profile exists, is public and has no block either way; every denial is null
│   │   ├── insights/repo.js         # createInsightsRepo(sql): getTimeZone / distinctWatchDates (dates as text, never Date) / getVisibilityFacts (soft-deleted profile = not existing); fetches facts, decides nothing
│   │   ├── insights/loadStreaks.js  # loadStreaksFromDatabase(c, {viewerId, profileId}) — joins withSql + repo + service + real clock for the route (thin glue, tested end to end against a throwaway Postgres in `test/db/glue.test.js`)
│   │   ├── referral/repo.js         # createReferralRepo(sql): findReferrerIdByCode / hasUsedCode / insertReferral({referrerId, referredId}) → true or false (`INSERT … ON CONFLICT (referred_id) DO NOTHING RETURNING id`, false = the user already had a referral) / completeReferralIfDone; only SQL, decides no rule
│   │   ├── referral/service.js      # useReferralCode({repo, userId, code}) → { outcome } with OUTCOME.OK / INVALID_FORMAT / NOT_FOUND / OWN_CODE / ALREADY_USED; the rules in order (upper-case, format 6-12 letters or digits, unknown code, own code, already used, insert, only then complete); knows nothing about HTTP
│   │   ├── referral/useCode.js      # useReferralCodeFromDatabase(c, {userId, code}) — joins withSql + repo + service for the route (thin glue, tested end to end against a throwaway Postgres in `test/db/glue.test.js`)
│   │   ├── calendar/ics.js          # pure RFC 5545 serializer: escapeText / formatDate / formatTimestampUtc / foldLine / serializeEvent / serializeCalendar; the feed itself is not built yet
│   │   ├── tmdb/
│   │   │   ├── client.js            # tmdbFetch(env, path, params, {ttl, language}) — fetch + cf cache + 429 retry
│   │   │   ├── normalize.js         # movie / show / collection / season / episode / person payloads → the field names the UI reads (id === tmdb_id)
│   │   │   ├── fields.js            # shared field rules: year, genres, keywords, pickTitle() (native-title swap)
│   │   │   ├── regional.js          # regional release date and certification
│   │   │   ├── cards.js  credits.js  watchProviders.js  searchResults.js  # list card (with NSFW flag), credits and filmography, watch-provider compaction, /search/multi rows
│   │   │   ├── lists.js             # list-kind → TMDB endpoint (or a /discover spec) + TTL map
│   │   │   ├── locale.js            # readLocale(c) — parses/validates lang/region/native/include_adult/providers query params
│   │   │   ├── recommend.js         # weighted-seed sampling + genre-taste scoring for POST /api/content/recommendations
│   │   │   ├── nsfw.js              # NSFW_KEYWORD_IDS / NSFW_TITLE_RE / NSFW_ALLOW_IDS / isNsfw() / filterNsfw() — single tunable module for adult-flag-evading content
│   │   │   ├── pathIds.js           # only plain digits from a request body may become part of a TMDB address
│   │   │   └── discover.js          # discoverParams() + runDiscover() — shared /discover/{movie,tv} builder (popular/top-rated list kinds, coming-soon, "available on your services", /discover/:type incl. the /adult page's adult_only/keyword/sort); backfillShowStatus() — see "Show status backfill" below
│   │   ├── routes/
│   │   │   ├── content.js           # mounts /api/content/*
│   │   │   ├── content/             # details (title, season, episode, person, collection) · browse (list, discover, genres) · reference (watch regions and providers, locales, certifications) · personal (POST batch, releases, recommendations) · cached.js
│   │   │   ├── search.js  images.js  sitemap.js  # /api/search · /api/posters and /api/image-proxy · /sitemap*.xml
│   │   │   ├── meta.js              # GET /api/meta?path= — link-preview/JSON-LD payload for the Pages Function (see SEO & Crawlability)
│   │   │   ├── rewards.js  announcements.js  import.js  # HTTP only: input in, service or repository call, answer out
│   │   │   ├── referral.js          # createReferralRoutes({auth, rateLimit, audit, useCode}) — POST /use/:code, a thin handler: outcome → [status, message] table; mounted at /api/referral in index.js with the real requireAuth / mutationRateLimit / auditLog("referral", ["code"]) / useReferralCodeFromDatabase
│   │   │   ├── insights.js          # createInsightsRoutes({auth, loadStreaks}) — GET /streaks/:profileId, mounted at /api/insights in index.js
│   │   │   └── admin/{index,users,stats,rewardCodes,tierRewards,referrals,auditLog,announcements}.js
│   │   ├── import/{validateJob,resolve,advance,commit,rows,jobRepo,filmKey}.js  # request check, TMDB matching, one step of a job, the database write, job SQL
│   │   ├── rewards/{claim,repo}.js  # claiming a reward code: the refusals and the transaction (the use is taken by a conditional update) / SQL
│   │   ├── announcements/{validate,repo}.js
│   │   ├── admin/                   # behind routes/admin/*: userRepo, rewardCodeRules + rewardCodes + rewardCodeRepo, tierRewardRules + issueTierReward + tierRewardRepo, auditLogFilters + auditLogRepo, statsRepo
│   │   ├── plans.js  paging.js  uuid.js  requestBody.js  httpStatus.js  # shared by routes: paid tiers and durations, ?page=&limit=, UUID check, JSON body, status codes
│   │   ├── content/                 # rules behind routes/content/*: titleDetail, collection, reference, batch, releases, recommendationRequest + recommendations, unknown (a TMDB 404 is "no entry")
│   │   ├── pageMeta/{loadPage,staticPages}.js  sitemap/{xml,staticPages}.js  # behind routes/meta.js and routes/sitemap.js
│   │   ├── cacheHeaders.js  searchQuery.js  # public Cache-Control header · the ?q= check both search routes use
│   │   └── lib/{letterboxdUri,csv,meta,structuredData}.js
│   └── test/                        # vitest — normalize / csv / nsfw / locale / client / discover / recommend / meta / audit / auth / env / ratelimit / alerts / monitors / import* / admin* / rewardsRoute / announcementsRoute / content* / publicRoutes / metaRoute / app / tierRewards / dates / streaks / ics / insightsService / insightsRoutes / referralService / referralRoutes; e2e/ = Playwright tests (own script, excluded from vitest) + e2e/helpers/environment.js; db/ = tests against a throwaway Postgres in Docker (own script, excluded from vitest; insights repo, timezone triggers, referral repo, the referral race, the two glue functions, import jobs, the reward claim race and the admin statements) + db/helpers/database.js
├── scripts/db-backup.sh              # nightly backup pipeline: pg_dump → gzip → age → file (run by the db-backup workflow; tested by tests/backup)
├── Backend/src/db/migrations/        # 001–050 SQL (no 022; 050 applied to the live database on 2026-12-08; 049 and 050 have `_down.sql` rollback files) — apply via Supabase MCP (only thing left under Backend/)
├── Frontend/functions/_middleware.js  # Cloudflare Pages Function: real 404s + edge link-preview injection (see SEO & Crawlability)
├── Frontend/scripts/                 # gen-og.mjs / gen-favicons.mjs (run via `npm run gen:assets`), readme-shots.mjs (regenerates Documentation/images/readme, which no page uses since the README was replaced on 2026-12-01 — public pages live, signed-in screens from an intercepted-Supabase demo account, never touches the real DB), guide-shots.mjs (regenerates the guides' screenshots in Documentation/images with the same demo account; calendars follow today's date, so check the months in the captions), shots/demoBackend.mjs (the demo account and capture helpers both scripts share), screenshot + test-account helpers
├── Frontend/src/
│   ├── main.jsx                      # Vite entry — mounts <App /> inside <BrowserRouter>
│   ├── App.jsx                       # Full route tree + auth/session bootstrap
│   ├── layouts/
│   │   ├── AppLayout.jsx             # Main shell with Navbar + Footer; mounts TierRewardModal + ImportStatusBadge (global background-import pill)
│   │   └── AuthLayout.jsx            # Minimal shell for auth pages
│   ├── pages/
│   │   ├── app/                      # Public + protected app pages (see route map below)
│   │   ├── auth/                     # Auth flow pages (see route map below)
│   │   └── admin/                    # Admin dashboard pages (AdminRoute guard)
│   ├── features/                     # Per-domain hooks — one hooks/ subfolder per domain
│   │   ├── content/                  # ── all TMDB-content reads go through here ──
│   │   │   ├── hooks/useContent.js   # useMovie/useShow/useSeason/useEpisode/usePerson/useCollection/useCertifications/useContentList/useDiscover/useGenres — cache keyed by `${localeKey}|${path}`
│   │   │   ├── hooks/useContentBatch.js  # POST /api/content/batch — hydrate cards for user-data rows; cache keyed by `${localeKey}:${cardKey}`
│   │   │   ├── hooks/useMediaBrowse.js   # shared engine for /movies + /shows (popular + coming-soon + genre rows + "Available on your services" row)
│   │   │   └── lib/keys.js           # cardKey(item), itemFromRow(row) — map a (media_type, tmdb_id) row to a batch item
│   │   ├── preferences/              # ── content-locale + streaming preferences ──
│   │   │   ├── PreferencesContext.jsx    # PreferencesProvider (wraps the route tree in App.jsx) / usePreferences() — showAdult, language, titleMode, region, watchRegions, watchProviders; update() writes profile + refreshes live
│   │   │   └── hooks/useWatchProviderCatalog.js  # useLocaleCatalog / useWatchRegionCatalog / useWatchProviderList / languageLabel()
│   │   ├── person/lib/filmography.js # mergeCredits/sortCredits/filterCredits/departmentsOf — PersonPage filmography sort+filter
│   │   └── admin/hooks/              # useAdminAnnouncements, useIsAdmin, … (via adminFetch.js Bearer helper)
│   ├── features/watchlist/hooks/     # useWatchlistItems (selects tmdb_id, hydrates via useContentBatch; markWatched), useItemWatchlistStatus, useWatchLog(target,session) — the watch diary of a movie, show, season or episode (writes shared with ratings in lib/watchLog.js, rules in src/lib/watchProgress.js)
│   ├── features/rating/hooks/        # useRating(mediaType, tmdbId, session, {tmdbShowId,seasonNumber,episodeNumber}), useCommunityRatings(mediaType, tmdbId)
│   ├── features/profile/hooks/       # useProfileData(username, session), useProfileRatings(profileId) — 100 at a time, useProfileStats(profileId, ownerTier), useProfileActivity({ratingsOf, watchesOf, isComplete}), useProfileStreak, useEditProfile(session)
│   ├── features/follows/hooks/       # useFollows(session), useOverageStatus(session, refreshKey) — NOTE: ReleasesCalendarPage and FollowsPage derive overage live from reactive arrays instead of calling this hook
│   ├── features/home/hooks/          # useHomeData(session, showAdult) — Popular/Suggested/"Popular on your services"/"Suggested on your services"/Coming soon/Movies/Shows; row set + order + visibility driven by lib/homeRows.js + prefs.homeRowOrder/homeHiddenRows. useSuggestionSeeds(session) — gathers ratings+watched titles as recommendation seeds. Both Suggested rows paginate (`hasMoreSuggested*`/`loadMoreSuggested*`) by incrementing `page` on `/api/content/recommendations` while folding every shown id into `exclude`
│   ├── features/collection/hooks/    # useCollectionData(id, session) — GET /api/content/collection/:id + follow state for its `parts`; backs CollectionPage
│   ├── features/myServices/hooks/    # useMyServicesPageData(session, showAdult, tier) — merged movie+show Popular/Top rated (sort=rated)/Suggested (resultsOnMyServices, paginated) rows + one discover-with-provider-filter row per movie genre and per show genre; backs MyServicesPage (Pro+ + provider/region picked, else gated)
│   ├── components/
│   │   ├── watchlist/                # AddToWatchlistButton — auto-adds to first list (upserts, since a watched title's row may need reactivating), toast + checklist picker (multi-list); compact prop for WatchlistsPage; WatchedPanel (rewatch diary — see below)
│   │   ├── rating/                   # HeartDisplay, RatingInput, RatingButton, RatingSidebar (always-visible sidebar widget), RatingHistogram (bar tooltips on hover), RatingHistoryPanel (only renders once a rating has changed at least once — see useRatingHistory.js)
│   │   ├── profile/
│   │   │   ├── generateProfileShareCard.js # Canvas card of a profile, story (9:16) or square: avatar, name, favourites, ratings chart where there is room, figures, top genres/decade (story). Rules in lib/profileShareCard.js
│   │   │   ├── ProfileShareModal.jsx # Draws the profile card in ui/ShareCardModal.jsx (Story/Square, preview at 1x beside the controls, Download at 2x and Share), which the Top 100 card uses too
│   │   │   └── AvatarPicker.jsx      # Avatar section on /profile/edit — initials (default, any tier) / TMDB movie or show poster (any tier, via MediaSearchModal) / cropped photo upload (Pro+ only, react-easy-crop) — see useEditProfile.js
│   │   │   # Also: ProfileFavourites, FavouritesEditor, ProfileStats (tier-gated blur), ProfileActivity, ProfileActivityRow
│   │   ├── detail/
│   │   │   ├── generateMediaShareCard.js # Canvas generator for the movie/show share card (story 9:16 only; optional caption). Black and white: uncropped poster, title and the user's hearts under its left edge
│   │   │   └── MediaShareModal.jsx # Preview beside the controls from md (stacked on phones), caption, Download (3x) + Share. Internally calls useRating to fetch user's rating for the media
│   │   ├── layout/                   # navigation.js (the IA: BROWSE/MORE/LIBRARY/SOCIAL/ACCOUNT link lists + useNavModel), Navbar (logo · text nav md+ with "More ▾" popover · search field lg+ / icon panel below · Radar · bell · account), AccountMenu (AccountMenuContent + AccountMenuButton: click-to-open avatar → Popover md+ / Sheet <md), MobileDrawer (left Sheet, every destination grouped), BottomTabBar (<md: Home · Browse · Search/My Services (per-user pref, Pro+ only) · Radar · You), NotificationBell (Popover, unread from CurrentUserContext), Footer, Breadcrumbs, PosterBackground
│   │   ├── ui/                       # Button, Input, Toggle, Select, Avatar, MediaSearchModal (movie/show search picker, shared by FavouritesEditor [both] + AvatarPicker [movies only]), OtpInput, PageHead, RichTextEditor, OverLimitBanner, ScrollBox (list that scrolls inside a limited height, with a fade while there is more below), …
│   │   ├── detail/                   # DetailPageLayout (hero + single-mount activity aside; see "Detail pages" below), DetailHero, MediaActionPanel, PosterCard (download button in the corner — fetches via tmdbImgProxied/`/api/image-proxy` at `original` size, since the raw TMDB CDN URL isn't fetchable cross-origin; shared by Movie/Show/Season/CollectionPage), CastGrid, FollowButton (blockedLabel prop), WhereToWatch (streaming-provider panel), AdminResyncButton (admin-only, role 4; shown on Movie/Show/Person pages), …
│   │   ├── home/                     # MediaCard, MediaGrid, MediaRow, ContentHero, ComingSoonList, QuickFollow, HeroBanner, SearchBar (autoFocus prop for the Navbar dropdown; also used inline on AppHomePage/MoviesPage/ShowsPage)
│   │   ├── auth/                     # AdminRoute (route guard)
│   │   ├── subscription/             # EarlyAdopterBanner, UpgradePromptToast, TierRewardModal (one-time "you've been upgraded" popup — reads unacked `tier_reward` rows, mounted in AppLayout)
│   │   └── static/                   # InfoPageShell
│   └── lib/
│       ├── supabase.js               # Supabase JS client (anon key, consent-aware storage)
│       ├── pwned.js                  # HaveIBeenPwned k-anonymity breached-password check (pure, fetch-injected, fails open) — replaces Supabase's Pro-only leaked-password protection
│       ├── api.js                    # apiFetch(path, {session}) + API_BASE — calls the Worker
│       ├── tmdbImage.js              # tmdbImg(path, size) / tmdbImgProxied(...) — replaces 21 hard-coded URLs
│       ├── credits.js                # toCast/toCrew — shape the Worker's flat cast/crew arrays
│       ├── followGate.js             # movieFollowBlock/showFollowBlock/followBlock — blocks NEW follows of released movies/finished shows (existing follows untouched); movieLifecycleLabel/showStatusInfo chips for FollowsPage
│       ├── importJob.js  listCache.js  profileBanner.js  certifications.js  structuredData.js  tierMeta.js  # background-import job id cache · list/browse snapshot cache · banner crop maths · cert labels · client JSON-LD builders · tier names metadata
│       ├── tier.js  cropImage.js  avatarUrl.js  # avatar support: isProTier()/isPremiumTier(); getCroppedImageBlob() (react-easy-crop pixel-crop → square JPEG Blob); avatarUploadUrl(path) (Supabase Storage public URL, sync)
│       ├── homeRows.js               # HOME_ROW_LABELS + DEFAULT_HOME_ROW_ORDER + effectiveHomeRowOrder() — home page row registry, shared by AppHomePage.jsx and SettingsPage.jsx
│       ├── cookieConsent.js  cn.js  validate.js  constants.js
├── tests/rls_tests/                  # RLS policy tests (node --test) — retarget follow inserts to tmdb_id
├── tests/{unit,backup,smoke}/        # breached-password check · backup pipeline + restore drill · live post-downgrade smoke (the Playwright e2e tests moved to worker/test/e2e/)
├── .github/workflows/ci.yml             # on push/PR touching worker/ or Backend/src/db/migrations/: unit tests in 4 timezones (UTC, Europe/Berlin, Pacific/Auckland, America/Los_Angeles) + Prettier check, ESLint, jscpd (in the UTC job); a second job `database` runs `npm run test:db` (Docker on the runner)
├── .github/workflows/deploy-worker.yml  # manual-dispatch backup; primary deploy = Cloudflare Workers/Pages Builds
├── .github/workflows/db-backup.yml      # nightly encrypted Supabase dump → R2 (Free plan has no backups)
└── Documentation/                    # the one docs folder (README.md indexes it): user guides (tutorial, how-to + How-Tos/ pages, about, conceptual, code-comments), contributing (one merged guide: setup, configuration, how we work, hooks, code style, testing, deployment, troubleshooting), clean-code-principles (each principle with the code that shows it, what enforces it and where it falls short), releases, todo (known work not done yet), announcements_system, deployment, subscription_system, tech-stack, database/schema, security/security, compliance/ (GDPR records, breach plan, rights-request SOP, NDA), images/ (screenshots of the guides), images/readme (generated by readme-shots.mjs, unused)
```

---

## Environment Variables

**Worker** — `wrangler.jsonc` `vars`: `ALLOWED_ORIGINS`, `SUPABASE_URL` (for JWKS), `BATCH_MAX` (18), `BATCH_SUBREQ_BUDGET` (36), `IMPORT_CHUNK_MAX` (10), `RELEASES_MAX_SHOWS` (12), `SITEMAP_PAGES` (8), `RECOMMENDATIONS_MAX_SEEDS` (6), `RECOMMENDATIONS_PROVIDER_CHECK_MAX` (15), `SHOW_STATUS_BACKFILL_MAX` (20) — defaults in `env.js`. Secret (`wrangler secret put`): `TMDB_API_KEY_SECRET`. Bindings: `HYPERDRIVE`. `triggers.crons: ["* * * * *"]` (1/min, the Free-plan minimum) drives `scheduled()` → `runImportTick` (background import jobs, `cron.js`) — no Durable Objects/alarms on Free. Local dev also needs the shell var `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` (= the Supabase pooler URL) + `worker/.dev.vars` with `TMDB_API_KEY_SECRET`.

**Frontend** — Pages production env vars: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (or `VITE_SUPABASE_ANON_KEY`), **`VITE_API_BASE_URL=https://api.watchpapa.tv`** (must be set — the frontend calls the Worker cross-origin). Local dev: `Frontend/.env` + `vite.config.js` proxies `/api` → `localhost:8787`.

**RLS tests** — root `.env`: `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.

---

## API Route Map (Worker — `worker/src/`)

**Locale contract** — every `/api/content*` and `/api/search*` route accepts these query params (parsed by `tmdb/locale.js` `readLocale(c)`); the Frontend appends them automatically (see TMDB Content Architecture below), so most call sites never build them by hand:

| Param | Example | Effect |
|---|---|---|
| `lang` | `pl-PL` | TMDB `language` (validated `xx-YY`, default `en-US`) |
| `region` | `PL` | Regional release-date pick (movie detail/batch) + forwarded to TMDB `region`/`watch_region` on discover/list-window endpoints |
| `native` | `pl` | Swap the display title to the TMDB original title when `original_language` matches (mode B: "original titles for my language, English for the rest") |
| `include_adult` (or `includeAdult`) | `true` | Unfiltered results; also gates the NSFW-keyword/title layer (`tmdb/nsfw.js`) |
| `providers` | `8\|337` | `with_watch_providers` on `/discover/:type` (pipe-separated TMDB provider ids, requires `watch_region`) |

**Content** (public, edge-cached — `routes/content.js` + `routes/{search,images,sitemap}.js`):

| Method | Path | Notes |
|---|---|---|
| `GET` | `/api/content/movie/:id` · `/show/:id` · `/show/:id/season/:n` · `/show/:id/season/:n/episode/:m` · `/person/:id` | `:id` = TMDB id. `append_to_response` credits/aggregate_credits/combined_credits + `release_dates,keywords,watch/providers` (movie/show), plus `content_ratings` (show only). One extra en-US fetch fills `overview`/`tagline` when the requested language has no translation (TMDB returns those empty, not falling back). Movie/show detail also carry `certification`/`certification_region` (from `release_dates`/`content_ratings`, region-matched) and, for movies, `collection` (`belongs_to_collection` passthrough) |
| `GET` | `/api/content/collection/:id` | `:id` = TMDB collection id → `{type:"collection", id, name, overview, poster_path, backdrop_path, parts:[...movie cards]}`. Missing `overview` in the requested language is backfilled from `/collection/:id/translations` (falls back to en-US) instead of a second `/collection/:id` fetch |
| `GET` | `/api/content/top/:type` | `:type` = movie \| show → `{results}`: the 100 best rated by TMDB score among titles at least a year old with 8,000 (movies) or 2,500 (shows) votes, adult and NSFW titles left out (`tmdb/top.js`, six `/discover` pages). One list for everyone per language, cached a day |
| `GET` | `/api/content/certifications` | `{movie:{US:[{certification,meaning,order}],…}, tv:{…}}` — TMDB `/certification/{movie,tv}/list`, static reference data cached at `TTL.certifications` (7d); used to label the per-title `certification` above |
| `GET` | `/api/content/search/collections?q=&page=` | TMDB has no "browse all collections" endpoint, only `/search/collection` — this wraps that; `/collections` is a search-only page for this reason |
| `GET` | `/api/content/list/:kind?page&include_adult` | kind ∈ movies-popular / shows-popular / movies-top-rated / … (see `tmdb/lists.js`). `movies-popular`/`shows-popular` are backed by TMDB `/trending/{movie,tv}/day` (rotates daily, unlike `sort_by=popularity.desc`); NSFW handled by the Worker-side `filterNsfw()` post-filter. `*-top-rated` are **served via `/discover/*`** so `include_adult`, NSFW-keyword exclusion, language and region all apply — TMDB's list endpoints ignore `include_adult` entirely |
| `GET` | `/api/content/discover/:type?with_genres&upcoming&page&with_watch_providers&watch_region&with_watch_monetization_types&adult_only&keyword&sort` | `:type` = movie \| tv — powers genre rows, "coming soon", and the "Available on your services" row. `adult_only=1` flips the NSFW keyword filter to *inclusion* (the hidden `/adult` page); `keyword=` narrows to one NSFW category (pipe-joined ids, validated against `nsfw.js`); `sort=` popular \| rated (adds `vote_count.gte=20`) \| newest — empty by construction unless `include_adult=true` |
| `GET` | `/api/content/adult/categories` | static `{categories:[{key,label,ids}]}` from `nsfw.js` `NSFW_CATEGORIES` — the `/adult` page's category filter; `ids` goes straight back as `keyword=` |
| `GET` | `/api/content/genres` | `{movie:[], tv:[]}` |
| `GET` | `/api/content/watch/regions?lang=` | `{regions:[{code,name,nativeName}]}` — TMDB `/watch/providers/regions` |
| `GET` | `/api/content/watch/providers?type=movie\|tv\|all&region=` | `{region, providers:[{id,name,logo_path,priority}]}` — TMDB `/watch/providers/{movie,tv}`, merged + priority-sorted for `type=all` |
| `GET` | `/api/content/config/locales?lang=` | `{languages:["en-US",…], countries:[{code,name,nativeName}]}` — TMDB `/configuration/primary_translations` + `/configuration/countries`; backs the Settings language/country pickers |
| `POST` | `/api/content/batch` | `{items:[…]}` → `{cards, missing}` — card hydration; movie items append `release_dates,keywords`, show items append `keywords` |
| `POST` | `/api/content/releases` | `{showIds, year, month}` → episode air dates |
| `POST` | `/api/content/recommendations` | `{items:[{type,id}], exclude:[{type,id}], page?, providers?, watchRegion?}` → `{results, resultsOnMyServices?}` — "Suggested for you" rows; **never edge-cached** (per-user), `Cache-Control: private`. `page` (default 1) re-fetches each seed's TMDB `/recommendations` at that TMDB page instead of page 1 — infinite scroll is the client incrementing `page` while folding every id it's already shown into `exclude` (the endpoint is stateless, so that client-side exclude growth is what keeps later pages from repeating earlier ones) |
| `GET` | `/api/search?q=&page=&include_adult=` (also accepts `includeAdult=`) | backed by TMDB's `/search/multi` — one relevance-ranked, type-mixed call (movies/shows/people) instead of three merged typed searches → `{results:[{type,tmdbId,title,originalTitle,posterPath,year,date,popularity,voteAverage,adult,nsfw}], page, total_pages}`; order is TMDB's own relevance ranking, preserved as-is (no re-sort, no per-type cap) |
| `GET` | `/api/posters` | 80 popular poster paths (auth-page wall) |
| `GET` | `/api/image-proxy?path=&size=` | streamed, CORS, edge-cached — for canvas/share cards |
| `GET` | `/sitemap.xml` · `/sitemap-{static,movies,shows,people}.xml` | from TMDB lists, 24h cache |
| `GET` | `/api/meta?path=` | Link-preview/JSON-LD payload `{httpStatus, noindex, title, description, canonical, ogType, ogImage, jsonLd[]}` for a frontend path — consumed only by `Frontend/functions/_middleware.js` (see SEO & Crawlability); always HTTP 200, `s-maxage=86400` |
| `GET` | `/health` | `{status:"ok"}` |

**User data** (`routes/referral.js`, `rewards.js`, `announcements.js`, `import.js`, `insights.js`, `admin/*`):

| Method | Path | Auth | Notes |
|---|---|---|---|
| `POST` | `/api/referral/use/:code` | JWT + mutation limit + audit | `{ok:true}`. The code is upper-cased and must be 6-12 letters or digits (`400 Invalid referral code format`); unknown code `404`; your own code `400`; you already used a code `409`. **Two requests of one user at the same time end as one success and one `409`** (the insert is `ON CONFLICT (referred_id) DO NOTHING`; before 2026-11-21 the second was a `500`). Built from `routes/referral.js` (HTTP) → `referral/service.js` (rules) → `referral/repo.js` (SQL); `check_and_complete_referral` and the reward triggers are untouched |
| `POST` | `/api/rewards/claim` | JWT + mutation limit + audit | `sql.begin()` transaction |
| `GET`/`POST`/`PATCH` | `/api/announcements[/…]` | public GET; JWT + requireEditor writes | SQL on `announcements`; POST/PATCH/archive audited |
| `POST` | `/api/import/jobs` | JWT + mutation limit + audit | `{uniqueFilms, ratingsSrc, watchlistSrc, watchlistId?, newWatchlistName?, conflictMode}` → inserts an `import_job` row (`pending`), advances it one step immediately via `waitUntil` (see "Import flow" below), returns `{jobId}`. No synchronous DB writes to `user_rating`/`watchlist_item` |
| `GET` | `/api/import/jobs/:id` | JWT (no mutation limit — polled every few seconds) | `{status, done, total, unresolvedCount, unresolved?, result?, error?}` — own jobs only |
| `DELETE` | `/api/import/jobs/:id` | JWT + mutation limit | marks a still-running job `cancelled` |
| `GET` | `/api/insights/streaks/:profileId` | JWT (global rate limit only, not audited: read-only) | `{current, longest, lastWatchedOn, timeZone}`, computed from `watch_log` in the profile's timezone (`profile.timezone`, fallback `Europe/Berlin`). Visible: your own always; someone else's only if their profile is public, not soft-deleted and not blocked in either direction (accepted observers of a **private** profile do not see it — deliberately stricter than `can_view_ratings`). **Every denial, an unknown profile and an invalid id answer the same `404 {error:"Not found"}`**, so nothing tells a private profile from a missing one. Built from `routes/insights.js` (HTTP) → `insights/service.js` (rule) → `insights/repo.js` (SQL); consumed by `useProfileStreak` |
| `GET` | `/api/import/export` | JWT | **JSON** `{ratings, watchlistItems}` keyed by tmdb_id — frontend composes the CSV |
| `*` | `/api/admin/{users,stats,reward-codes,tier-rewards,referrals,audit-log,announcements}/*` | JWT + requireAdmin (role 4) | |

Dropped vs the old Express API: `/api/inject`, `/api/resolve`, `/api/import/run`, `/api/import/sync-status`, `/api/import/resolve`, `/api/import/commit` (replaced by `/api/import/jobs`), `/api/admin/resync*`, `/api/admin/script-logs`, `/api/admin/stats/queue`.

**Admin routes** (all: adminLimiter + requireAuth + requireAdmin, role = 4):

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/admin/users/search?email=` | Search users |
| `GET` | `/api/admin/users/staff` | Role 3 + 4 accounts |
| `PATCH` | `/api/admin/users/:id/role` | Set user role (0, 3, or 4) — audited (`admin_role_set`, `target_user_id` set) |
| `POST` | `/api/admin/users/:id/grant-tier` | Upgrade tier via `apply_tier_upgrade` (upgrade-only, no downgrade) — audited (`admin_tier_granted`) |
| `PATCH` | `/api/admin/users/:id/tier` | Direct tier set — any tier incl. `free` and `god`; bypasses rank guards; `free` deletes the subscription row — audited (`admin_tier_set`) |
| `*` | `/api/admin/reward-codes` | `GET /` list · `POST /generate` · `GET /export` · `POST /bulk` · `GET /:id/claims` · `POST /` · `PATCH /:id` (toggle) · `PUT /:id` · `DELETE /:id` — every write audited (`reward_code_generated/created/toggled/updated/deleted/bulk`) |
| `POST` | `/api/admin/tier-rewards` | Bulk tier reward — `{tier, durationDays, message?, target:'all'\|'selected', userIds?}` → grants a higher plan (via `apply_tier_upgrade`, upgrade-only) to every eligible active user or a picked set, writes a `tier_reward` ledger row per genuine recipient (drives the one-time popup + a `tier_reward` notification via that table's trigger). One audit row (`admin_tier_reward`, batch id + counts in `body`); the `tier_reward` rows are the per-user trail |
| `GET` | `/api/admin/tier-rewards` | Recent reward batches (grouped by `batch_id`) for the history table |
| `GET` | `/api/admin/tier-rewards/eligible-count?tier=` | `{total, eligible}` active users — blast radius for the "All users" confirm dialog |
| `GET` | `/api/admin/stats/early-adopters` · `/stats/early-adopters/list` · `/stats/tiers` | Early-adopter count + paginated list; tier distribution |
| `GET` | `/api/admin/referrals/leaderboard` | Referral summary + top 100 referrers |
| `GET` | `/api/admin/audit-log[/actions\|/auth]` | App-event log with `action`/`email`/`user_id`/`target_user_id`/`path`/`source`/date filters (`/actions` serves the registry that drives them); `/auth` is a read-only tab over Supabase's own `auth.audit_log_entries` (sign-in/out, OAuth, recovery, token refresh, deletion) |
| `GET` | `/api/admin/stats/catalog` | Row counts for the user-data/activity tables (ratings, follows, watchlists, favourites, …); the content-table counts are gone with the mirror |
| `*` | `/api/admin/announcements` | `GET /` (incl. archived) · `PATCH /:id/restore` · `DELETE /:id` (create/edit/archive live on the editor-level `/api/announcements`) |

---

## Frontend Route Map

| Path | Guard | Component | Notes |
|---|---|---|---|
| `/login` | PublicOnly | `LoginPage` | Redirect signed-in users → `/` |
| `/register` | PublicOnly | `RegisterPage` | |
| `/verify-email` | PublicOnly | `VerifyEmailPage` | |
| `/forgot-password` | PublicOnly | `ForgotPasswordPage` | |
| `/reset-password` | None | `ResetPasswordPage` | |
| `/complete-username` | Protected (setup) | `CompleteUsernamePage` | Required gate after first signup; redirects away if username exists |
| `/` | Public | `AppHomePage` | |
| `/search` | Public | `SearchPage` | |
| `/adult` | Public (self-guards) | `AdultPage` | Hidden browse page — only reachable/linked when both `showAdult` and `showAdultTab` are on (else `<Navigate to="/">`); warning interstitial once per tab |
| `/movies` | Public | `MoviesPage` | |
| `/movies/:id` | Public | `MoviePage` | `:id` = TMDB id (everywhere now) |
| `/shows` | Public | `ShowsPage` | |
| `/shows/:id` | Public | `ShowPage` | |
| `/shows/:id/seasons/:seasonNumber` | Public | `SeasonPage` | |
| `/shows/:id/seasons/:seasonNumber/episodes/:episodeNumber` | Public | `EpisodePage` | |
| `/{movies,shows,people}/tmdb/:tmdbId` | Public | `TmdbRedirect` | legacy → `<Navigate>` to `/{kind}/:tmdbId` |
| `/top/:kind` | Public | `TopPage` | `movies` or `shows` (`/top` goes to movies, anything else is the 404 page): the 100 best rated, from `GET /api/content/top/:type`. Signed in: progress with milestones at 25/50/75/100, a share card, All / Not seen / Seen (`?filter=`), and on each row your rating and watch dates, **Seen it** (an undated watch, with Undo) and **Watchlist**. `useTopDiary` reads the record for all 100 at once; a title is seen when rated or logged, a show also when its seasons and episodes add up (`lib/topList.js`) |
| `/collections` | Public | `CollectionsPage` | Search-only collection browser (TMDB has no "list all collections" endpoint) — a search box + result grid of `CollectionCard`s linking into `/collections/:id`; an empty box offers well-known franchise names as one-click searches. The query is kept in `?q=` |
| `/collections/:id` | Public | `CollectionPage` | TMDB collection hub — banner + overview + `FilmList`, numbered rows of `parts` in release order (movies only, TMDB has no show collections); linked from `MoviePage` when `movie.collection` is set |
| `/my-services` | Public | `MyServicesPage` | Full browse page for "your services" (Pro+ + at least one provider/region picked in Settings, else an upgrade/setup prompt): Popular, Suggested for you, Top rated (all provider-filtered, paginated), plus one "Popular on `<service>`" row per provider the user picked; an index under the title jumps to each row |
| `/people` | Public | `PeoplePage` | |
| `/people/:id` | Public | `PersonPage` | |
| `/calendar` | Protected | `ReleasesCalendarPage` | Requires session (redirects to `/login` signed-out — the calendar is entirely a followed-titles view). Today's releases highlighted amber; multiple episodes from same season collapse to "Season X"; hovered day scales 6% with a light border; calendar blocked (overage gate) when follow count exceeds tier limit — computed live from reactive arrays. Desktop always shows the month grid; phone has a List ⇆ Week toggle (`mobileView` state, defaults to List). Week view = 7 Mon–Sun full-width rows for one calendar-row week with its own ‹ prev / next › + "This week" nav (`weekIdx` into that month's `toWeeks()` rows; edge nav rolls to the adjacent month). Days outside the loaded month render greyed with no entries — `useCalendarData` is month-scoped |
| `/updates` | Public | `UpdatesPage` | Announcements feed |
| `/subscription` | Public | `SubscriptionPage` | |
| `/about`, `/help`, `/terms`, `/contact`, `/privacy`, `/certifications` | Public | `StaticInfoPages` | Footer pages, rewritten 2026-09-05 to match the current feature set (see Recent Fixes). Internal links use `<Link>`; `LAST_UPDATED` const at the top of the file is the Terms/Privacy "last updated" date — bump it whenever either changes.  `/certifications` (`CertificationsInfoPage`) explains movie/show certifications with a per-country lookup table off `/api/content/certifications`; linked from the badge on `MoviePage`/`ShowPage` and the footer |
| `/settings` | Protected | `SettingsPage` | Requires session |
| `/users` | Protected | `UserSearchPage` | Find People |
| `/feed` | Protected | `ActivityFeedPage` | Activity feed of people you observe |
| `/observe-requests` | Protected | `ObserveRequestsPage` | Pending observe requests |
| `/notifications` | Protected | `NotificationsPage` | Grouped by day, filtered (All, Episodes, Movies, Streaming, People), mute per title |
| `/watchlists` | Protected | `WatchlistsPage` | Tabbed page: all lists as tabs, items + All/Watched/Unwatched filter shown inline |
| `/follows` | Protected | `FollowsPage` | All followed shows + movies with unfollow buttons; tabs Shows/Movies; overage banner |
| `/u/:username` | Protected | `ProfilePage` | Public profile: bio, tier badge, 5 favourites, stats (owner-tier-gated), ratings grid |
| `/u/:username/observers` · `/observing` | Protected | `ObserveListPage` | |
| `/u/:username/ratings` | Protected | `ProfileRatingsPage` | All ratings, 100 at a time |
| `/u/:username/activity` | Protected | `ProfileActivityPage` | Everything rated and (own profile) watched, one row per day, streaks marked; 100 at a time |
| `/profile/edit` | Protected | `EditProfilePage` | Bio (200 chars), 5 favourites, avatar, banner |
| `/import` | Protected | `ImportPage` | Import from Letterboxd CSV or watchpapa CSV; parses client-side, then hands off to a background `import_job` (see "Import flow" below) and polls status — safe to close the tab once started |
| `/admin` | AdminRoute (role=4) | `AdminPage` (nested) | |
| `/admin` (index) | Admin | `StatsPage` | |
| `/admin/reward-codes` | Admin | `RewardCodesPage` | |
| `/admin/tier-rewards` | Admin | `TierRewardsPage` | Grant a higher plan to all / picked users at once (tier · days · optional message); recent-batches table. Recipients see `TierRewardModal` + a bell notification |
| `/admin/early-adopters` | Admin | `EarlyAdoptersPage` | |
| `/admin/users` | Admin | `UserLookupPage` | |
| `/admin/referrals` | Admin | `ReferralLeaderboardPage` | |
| `/admin/audit-log` | Admin | `AuditLogPage` | App events / Auth events tabs |
| `/admin/announcements` | Admin | `AnnouncementsPage` | |
| `/admin/staff` | Admin | `StaffPage` | |
| `/admin/catalog-stats` | Admin | `CatalogStatsPage` | Row counts for the user-data tables |
| `*` | — | `NotFoundPage` | Catch-all (branded 404, `noindex`) — see "SEO & crawlability" below. `/admin/script-logs` and `/admin/resync` rows removed 2026-10 (routes/components don't exist). |

Route guards defined in `App.jsx`: `PublicOnlyRoute`, `ProtectedRoute`, `PublicRoute`, `AdminRoute` (in `components/auth/AdminRoute.jsx`).

All page components in `App.jsx` are `React.lazy()`-loaded (one chunk per route) except `AppHomePage`, which stays eager since it's the landing route; `RouteTree` wraps `<Routes>` in a single `<Suspense fallback={<RouteFallback />}>`. `vite.config.js` also splits vendor code via `build.rollupOptions.output.manualChunks` (`react`, `supabase`, `editor` — the tiptap/prosemirror stack, pulled in only by the public `/updates` page) — Vite 8 runs on Rolldown, which only accepts the function form of `manualChunks`, not Rollup's object shorthand.

---

## SEO & Crawlability

Added 2026-10 (custom 404 + general discoverability pass).

- **`Frontend/functions/_middleware.js`** — a Cloudflare Pages Function (runs in front of every request to `watchpapa.tv`; requires the Pages project's **Root directory set to `Frontend/`**, build command `npm run build`, output `dist`; auto-detected from `functions/` with no `wrangler.toml` needed — **do not add one with `pages_build_output_dir`**, it makes Pages treat the file as authoritative project config and can silently stop injecting the dashboard's Production environment variables (`VITE_SUPABASE_URL` etc.) into the build — this broke production once, 2026-10-13, fixed by deleting it). Two jobs:
  1. Returns a real **HTTP 404** for any URL not in its `KNOWN_ROUTES` allowlist (mirrors the route table above) — Cloudflare Pages' default SPA fallback otherwise serves `index.html` with 200 for everything (soft 404s). React still renders `NotFoundPage` for the same request.
  2. **Only for search-engine and link-preview User-Agents** (`META_AGENTS` in the middleware; the lookup is a second billed request and browsers set the tags themselves, so everyone else gets the plain shell, with 200 for a nonexistent content id; add new preview bots to the list, tests in `worker/test/pagesMiddleware.test.js`): for content-detail routes (`/movies/:id`, `/shows/:id[/seasons/:n[/episodes/:m]]`, `/people/:id`, `/collections/:id`) and a handful of static routes, calls the Worker's `GET /api/meta?path=` and uses `HTMLRewriter` to rewrite `<title>`/description/OG/Twitter/canonical and inject JSON-LD into the SPA shell **before** it reaches the client — social/chat crawlers (Facebook, X, Slack, Discord, iMessage, WhatsApp, LinkedIn) don't execute JS, so without this every shared link previewed as the generic homepage. Rewritten tags carry `data-rh="true"` (matching `index.html`'s static tags) so react-helmet-async reconciles them cleanly on hydration instead of duplicating.
- **`worker/src/routes/meta.js`** + **`worker/src/lib/{meta,structuredData}.js`** — the `/api/meta` endpoint. Parses the requested path, fetches the minimal TMDB object (no `append_to_response`) via the existing `tmdbFetch`/`normalize*`, and returns `{ httpStatus, noindex, title, description, canonical, ogType, ogImage, jsonLd[] }` (always HTTP 200 itself, `s-maxage=86400` edge-cached — `httpStatus` in the body is what the Pages Function sets on the HTML). `lib/structuredData.js` builders (`movieJsonLd`, `tvSeriesJsonLd`, `tvSeasonJsonLd`, `tvEpisodeJsonLd`, `personJsonLd`, `collectionJsonLd`, `breadcrumbJsonLd`, `organizationJsonLd`, `websiteJsonLd`) are **deliberately duplicated** (not imported) in `Frontend/src/lib/structuredData.js` for the equivalent client-side JSON-LD every detail page's `PageHead` emits — two runtimes, no shared package; keep both in sync. Tested in `worker/test/meta.test.js`.
- **`Frontend/src/pages/app/NotFoundPage.jsx`** — the catch-all (`App.jsx` `path="*"`) and what `_middleware.js`'s 404 response ultimately renders: `AppLayout` + `PageHead noindex` + `SearchBar` + quick links.
- **`PageHead.jsx`** — `jsonLd` prop now accepts an object **or an array** (every detail page passes `[entityJsonLd, breadcrumbJsonLd(breadcrumbs)]`); title suffix de-dupes (`title.endsWith(SITE_NAME)`); default OG/Twitter image is `/og-default.png` (1200×630, generated by `Frontend/scripts/gen-og.mjs`, not the old SVG logo — social unfurlers don't render SVG).
- **Favicon/manifest set** (`Frontend/public/{favicon.ico,favicon-*.png,apple-touch-icon.png,icon-*.png,site.webmanifest}`) generated by `Frontend/scripts/gen-favicons.mjs` (`sharp` + `png-to-ico`, local-only devDeps). Both `gen:*` scripts are run manually (`npm run gen:assets`) and their outputs committed — **never wired into the Pages build** (no headless browser/image lib in CI).
- `robots.txt` now `Disallow`s every auth-gated/gated prefix (`/u`, `/feed`, `/watchlists`, `/follows`, `/notifications`, `/import`, `/observe-requests`, `/users`, `/calendar`, `/profile`, `/my-services`, `/adult`) and points `Sitemap:` straight at `api.watchpapa.tv` (skips the `_redirects` 301 hop). `ProfilePage`/`ProfileRatingsPage` also set `PageHead noindex` (defense in depth — the routes are `ProtectedRoute`-gated either way, so a crawler can't actually render them).
- **JSON-LD escaping (2026-12-08):** the Pages Function appends JSON-LD to `<head>` as raw HTML, so `jsonLdScript()` in `Frontend/functions/_middleware.js` escapes `<` as `\u003c`; TMDB text is community-editable and could otherwise end the `<script>` tag. Anything else appended with `{ html: true }` needs the same care.
- **`Frontend/public/_routes.json`** — scopes the Pages Function: `include: ["/*"]`, `exclude` = `/assets/*`, `/api/*`, `/sitemap*`, favicons/icons, manifest, `robots.txt`, `llms.txt`. Without it the middleware ran (and billed a Function invocation against the free 100k/day) for every JS/CSS/image request. HTML routes still go through the middleware, so the real-404 behaviour is unchanged. Add new root-level static files to `exclude`.
- **Discord alerts** (all alert-only, post to one Discord/Slack webhook; no-op until their secrets exist):
  - **Worker monitors** — `worker/src/monitors.js` (+ `alerts.js` helpers, `trafficGuard.js` pure helpers), run from the `scheduled` handler on every 10th cron minute. Secrets: `ALERT_WEBHOOK_URL`, `CF_ANALYTICS_TOKEN` (API token, Zone → Analytics → Read on watchpapa.tv); vars in `wrangler.jsonc`: `CF_ZONE_ID`, `TRAFFIC_ALERT_THRESHOLD` (1500), `QUOTA_ALERT_LEVELS` (`50000,80000`), `ERROR_ALERT_THRESHOLD` (15). Four checks: (1) **traffic spike** — one User-Agent ≥ threshold requests in 15 min, counting only `requestSource:"eyeball"` (not our own subrequests or Cloudflare's) and ignoring WAF-403s, message includes a ready WAF expression (substring match only for a self-declared bot name; a browser-like UA gets an exact match with Managed Challenge on the website); (2) **quota warning** — estimated billed requests for the UTC day (api-host requests + HTML page loads + 1/min cron, from sampled zone analytics, so approximate) crossing 50k/80k of the Free 100k/day; (3) **API errors** — ≥15 5xx from `api.watchpapa.tv` in 15 min; (4) **new registrations** — `auth.users` rows created in the previous 10-min window, excluding soft-deleted accounts (`profile.deleted_at`), with "Total users" = non-deleted `profile` rows (username + provider only, never email; deterministic windows so no cursor, a skipped tick skips that window). Checks 1–3 share ONE GraphQL subrequest (cron also runs the import job under the 50-subrequest cap). De-dupe is best-effort via the per-colo Cache API (1 h per UA / errors, 1 per level per day). Tests: `worker/test/{trafficGuard,monitors}.test.js`.
  - **Uptime** — `.github/workflows/uptime.yml`, hourly (at :07) from GitHub (outside Cloudflare on purpose — in-Worker alerts can't fire if the Worker is out of quota), pings `watchpapa-api.dursky-k.workers.dev/health` and `watchpapa.pages.dev/` (NOT the custom domains: Cloudflare Bot Fight Mode managed-challenges GitHub's datacenter IPs with a 403 and can't be skipped on Free; so this checks the deployments, not custom-domain routing/DNS); repo secret `DISCORD_WEBHOOK_URL`.
  - **Backup failure** — last step of `.github/workflows/db-backup.yml` (`if: failure()`), same `DISCORD_WEBHOOK_URL` repo secret (allow-listed in `tests/backup/db-backup.test.js`).
- **Proxy-botnet incident (2026-12-07):** a headless browser posing as Chrome 145 and 143 on Windows exhausted the free daily quota, spread over ~6.9k IPs with at most 28 requests/h each, so **per-IP rate limiting does not help**. Each crawled movie/show page cost a Pages invocation, `/api/meta`, the content call and usually `certifications`/`watch/regions` (those two were ~60% of external API calls; since fixed in the repo: country names come from `Intl.DisplayNames`, `components/detail/CertBadge.jsx` fetches certifications only on hover/focus, `/api/meta` is bot-only, and Worker observability is sampled at 10%, errors included). Mitigation: a dashboard WAF custom rule, Managed Challenge on `watchpapa.tv` for those two exact User-Agents; challenges started 11:41 UTC and the crawler's API calls stopped within a minute. **Never block on a browser User-Agent prefix** (the traffic-spike alert suggested one that matches every Windows visitor). In zone analytics, the empty User-Agent is our own `edgeWorkerFetch` subrequests (TMDB, `/api/meta`) and `nginx-ssl early hints` is Cloudflare's `earlyHintsCache`; filter `requestSource:"eyeball"` to see real clients.
- **Backup WAF rule (enabled 2026-12-07 23:12 UTC):** the botnet came back as Chrome 155 on Linux and the rule challenged ~94% of its page requests in the first minutes. If a crawler rotates User-Agents, use a **Managed Challenge** custom rule that ignores them: `(http.host eq "watchpapa.tv" and not cf.client.bot and (starts_with(http.request.uri.path, "/movies/") or starts_with(http.request.uri.path, "/shows/") or starts_with(http.request.uri.path, "/people/")))`. Real visitors get an occasional check and Cloudflare's verified bots skip it; check link previews after turning it on, and turn it off when the flood ends.
- **`BlockBots` dashboard rule blocks search engines (found 2026-12-07):** `(cf.verified_bot_category in {"Search Engine Crawler"}) or (cf.client.bot)` → Block, which 403s Googlebot, Bingbot and link previews on both hosts. Proposed replacement, not yet confirmed applied: `(cf.verified_bot_category in {"AI Crawler" "Search Engine Optimization"})`. Check this rule first for any SEO or link-preview problem.
- **ExaSearchBot incident (2026-10-19/20):** `ExaSearchBot/1.0` (crawler.exa.ai) loaded ~47k full pages (~870k requests incl. assets; peak ~90k/h) and exhausted the free daily request quota again — ~70k `/api/*` Worker calls (27k of them 429'd by `RL_GLOBAL`) plus ~47k Pages invocations. Mitigation: `ExaSearchBot`/`Exabot` `Disallow: /` in `robots.txt` and the zone WAF rule extended to `(http.user_agent contains "ShapBot") or (http.user_agent contains "ExaSearchBot")` → Block. Diagnose via the zone GraphQL `httpRequestsAdaptiveGroups` grouped by `userAgent` (wrangler's OAuth token can read it); `wrangler tail` only shows live traffic.
- **ShapBot incident (2026-10-15):** `ShapBot/0.1.0` (headless browser, Google Cloud IPs) crawled the `/people/<id>` graph — ~125 Pages invocations/min plus `/api/meta` + `/api/content/*` Worker calls and uncached TMDB fetches. Mitigation: `User-agent: ShapBot / Disallow: /` in `robots.txt`, `_routes.json` above, and a Cloudflare WAF custom rule (`(http.user_agent contains "ShapBot")` → Block) on the `watchpapa.tv` zone (Free plan, zone-level Security → Security rules; the account-level "WAF" page is Enterprise-only and not needed), managed in the dashboard, not in the repo. Verified 2026-10-15: ShapBot UA → 403, normal UA → 200, and a 60 s tail showed no crawler traffic on the Worker or Pages. If request counts spike again, tail `watchpapa-api` and the Pages deployment and group by `user-agent`/`cf-connecting-ip`.
- Sitemap (`worker/src/routes/sitemap.js`, static pages in `sitemap/staticPages.js`) entries now carry `<lastmod>` (`STATIC_LASTMOD` const for static routes; content routes still have none — TMDB list endpoints carry no cheap per-item mtime); `/certifications` added to `STATIC_URLS`.
- Dropped unused frontend deps `react-markdown`, `remark-gfm`, `html2canvas` (zero import sites).

---

## Database Schema Summary

**Content tables** — `movie`, `show`, `season`, `episode`, `person`, `person_aka`, `genres`, `department`, `job`, `movie_credits`, `show_credits`, `episode_credits`, `movie_genre`, `show_genre`, `script_logs` still exist but are **empty** (migration 031 `TRUNCATE`d them; schema/indexes/RLS/`tmdb_id` unique constraints kept). Nothing reads or writes them — all content is live from TMDB via the Worker.

**User / auth tables** — content is now referenced by **`tmdb_id`**, not a local FK:

| Table | PK | Key columns | Notes |
|---|---|---|---|
| `profile` | `uuid` (= `auth.users.id`) | `username` (unique, nullable), `role`, `bio`, `date_of_birth` (nullable), `setting_display_adult_content`, `referral_code`, `email_marketing_opt_in`, `setting_language` (default `en-US`), `setting_title_mode` (`translated`\|`native_original`), `setting_region` (nullable ISO 3166-1), `setting_watch_regions` (`TEXT[]`, ≤5), `setting_watch_providers` (`INTEGER[]`, ≤50), `avatar_type` (`default`\|`poster`\|`upload`), `avatar_poster_media_type`/`avatar_poster_tmdb_id`/`avatar_poster_path`, `avatar_upload_path`, `setting_home_row_order`/`setting_home_hidden_rows` (`TEXT[]`, ≤20 each), `timezone` (`text NOT NULL DEFAULT 'Europe/Berlin'`, validated against `pg_timezone_names` by a trigger; migration 049) | role: 0=user, 3=editor, 4=admin |
| `user_rating` | `bigint` identity | `profile_id`, `media_type` ('movie'\|'show'\|'season'\|'episode'), `tmdb_id`, `tmdb_show_id`+`season_number`(+`episode_number`) for season/episode, `value` (1–10) | UNIQUE `(profile_id, media_type, tmdb_id)`. RLS read via `can_view_ratings()`. Insert/update fires `log_user_rating_change()` → `user_rating_history` (migration 039). |
| `user_rating_history` | `bigint` identity | `profile_id`, `media_type`, `tmdb_id`, `value`, `changed_at` | Own-read-only; written only by the trigger above, not by clients. One row per initial rating + every later value change (not per clear). See `RatingHistoryPanel.jsx`. |
| `watch_log` | `bigint` identity | `profile_id`, `media_type` ('movie'\|'show'\|'season'\|'episode'), `tmdb_id`, `tmdb_show_id`, `season_number`, `episode_number`, `started_at`, `watched_at` (date, nullable), `is_undated`, `created_at` | Own-rows RLS. One row per (re)watch; at most one unfinished (`watched_at` empty) and one undated (`is_undated`) per title. Source of truth for "watched"; see `WatchedPanel.jsx` / `useWatchLog.js`. Triggers fill a missing day with today in the profile's timezone and reject a later one (`WATCHED_AT_IN_FUTURE`). The streak is computed from the distinct `watched_at` dates; there is no streak table. Seasons, episodes, ranges and undated watches came with migration 051. |
| `profile_favourite` | `bigint` identity | `profile_id`, `position` (1–5), `media_type`, `tmdb_id` | UNIQUE `(profile_id, position)` |
| `user_followed_movies` | `bigint` identity | `profile_id`, `tmdb_id` | UNIQUE `(profile_id, tmdb_id)` |
| `user_followed_shows` | `bigint` identity | `profile_id`, `tmdb_id` | UNIQUE `(profile_id, tmdb_id)` |
| `user_subscriptions` | `uuid` | `profile_id`, `tier`, `is_early_adopter`, `expires_at`, `ea_banner_dismissed` | Use `get_effective_tier()` RPC — never raw `tier` |
| `reward_codes` | `uuid` | `code`, `tier`, `duration_days`, `max_uses`, `is_active` | |
| `reward_code_claims` | `uuid` | `code_id`, `profile_id` | Prevents duplicate claims |
| `tier_reward` | `bigint` identity | `profile_id`, `batch_id`, `tier`, `duration_days` (NULL = lifetime), `expires_at`, `message` (≤280), `granted_by`, `acknowledged_at` | Per-recipient ledger for admin bulk tier rewards (migration 047, `/admin/tier-rewards`). Own-read RLS; no client writes — Worker inserts, `acknowledge_tier_rewards(p_ids)` RPC clears. `AFTER INSERT` trigger `tier_reward_notify()` drops a `tier_reward` notification. `TierRewardModal.jsx` shows unacked rows as a one-time popup. |
| `referrals` | `uuid` | `referrer_id`, `referred_id` (`UNIQUE`, constraint `referrals_referred_id_key`: a user can use one code, and the route's `ON CONFLICT (referred_id)` relies on it) | CHECK `referrer_id <> referred_id` |
| `audit_events` | `uuid` | `action`, `user_id`, `target_user_id`, `email`, `ip`, `method`, `path`, `body`, `status`, `source` (`worker`\|`db`\|`auth`), `created_at` | Written by the Worker's `auditLog` middleware (`source='worker'`) or a DB trigger via `audit_write()` (`source='db'`, migration 044); `auth` events live separately in Supabase's own `auth.audit_log_entries`, read-only. RLS: no client SELECT/INSERT — admin-only via the Worker. 90-day retention (migration 023). |
| `announcements` | `uuid` | `title`, `body`, `archived`, `author_id`, `archived_by`, `archived_at` | |
| `watchlist` | `bigint` identity | `profile_id`, `name`, `created_at`, `updated_at` | Per-tier limit enforced by `enforce_watchlist_limit` trigger |
| `watchlist_item` | `bigint` identity | `watchlist_id` FK, `media_type` ('movie'\|'show'), `tmdb_id`, `watched` (legacy, unused by new code), `added_at` | UNIQUE `(watchlist_id, media_type, tmdb_id)`. Purely "is this on my to-watch list" now — rating or logging a watch (`watch_log`, above) deletes the row outright rather than flipping `watched`. That column only still matters as a defensive read-side filter for any pre-migration-038 row that has it set. See "Rewatch diary" below. |
| `import_job` | `bigint` identity | `profile_id`, `status` (`pending`\|`resolving`\|`committing`\|`done`\|`failed`\|`cancelled`), `payload` (jsonb: `uniqueFilms`/`ratingsSrc`/`watchlistSrc`/`watchlistId`/`newWatchlistName`/`conflictMode`), `resolved` (jsonb filmKey→tmdbId), `unresolved` (jsonb display strings), `resolve_cursor`, `total`, `result`, `error` | Background Letterboxd/watchpapa import queue (migration 048). Own-read RLS; Worker writes via the pooler role. Advanced by the `worker/src/cron.js` Cron Trigger (1/min — no Durable Objects on Free plan); each chunk commits its own `user_rating`/`watchlist_item` rows immediately (see "Import flow" below) rather than one commit at the end, so `result` accumulates across chunks and `committing` is a legacy status only. |

---

## watchpapa CSV format

Used for both export (from Settings) and import (on `/import` page). Round-trips cleanly.

```
Date,Name,Year,MediaType,WatchlistName,Rating,Watched
2026-01-15,Oppenheimer,2023,movie,,10,
2026-01-20,Interstellar,2014,movie,My List,9,true
```

| Column | Type | Notes |
|---|---|---|
| `Date` | `YYYY-MM-DD` | Date added/rated |
| `Name` | string | Film title |
| `Year` | 4-digit string | Release year |
| `MediaType` | `movie` | Only movies currently (Letterboxd is movies-only) |
| `WatchlistName` | string | Watchlist name, empty if rating-only row |
| `Rating` | integer 1–10 | watchpapa scale; empty if not rated |
| `Watched` | `true`/`false` | Watchlist watched status; empty if not in a watchlist |

`POST /api/import/jobs` also accepts Letterboxd CSV format (auto-detected by headers: `Letterboxd URI` column). Letterboxd ratings (0.5–5) are multiplied by 2 to convert to the 1–10 scale.

### Import flow (background job)

`ImportPage.jsx` still parses the CSV and dedupes to a unique film list client-side, but no longer drives the resolve/commit loop itself — it hands everything to `POST /api/import/jobs` once and polls `GET /api/import/jobs/:id` (every ~2s on `/import`, every ~5s via the global `ImportStatusBadge` mounted in `AppLayout.jsx`). The job id is cached in `localStorage` (`Frontend/src/lib/importJob.js`) so progress survives a reload or the tab being closed and reopened — the import itself keeps running server-side regardless.

Driven entirely by the Cron Trigger (`triggers.crons`, every minute — the Free plan's minimum, no Durable Objects/alarms available). Two earlier designs were tried and abandoned here, worth knowing before changing this again: (1) each chunk firing the next one itself via a self-fetch (`ctx.waitUntil(fetch(own url))`) so a whole import would finish in seconds — this **never actually worked in production**: confirmed via `wrangler tail` that the self-chain call landed once but never continued itself past that first hop (likely some Workers-side restriction on a same-zone self-fetch from inside `waitUntil` — not fully diagnosed), so only the periodic cron tick was ever really advancing anything; (2) processing `JOBS_PER_TICK(3) × STEPS_PER_JOB_PER_TICK(4)` chunks per tick in-process — hit Cloudflare's **50-subrequests-per-invocation** ceiling (each 10-film chunk can cost up to ~20 TMDB fetches) and, worse, treated that as a permanent job failure instead of "just stop this tick, resume next one." Current values (`worker/src/cron.js`): `JOBS_PER_TICK = 1`, `STEPS_PER_JOB_PER_TICK = 2` (worst case ~40 subrequests, safely under 50); a step that throws just breaks the tick's loop without touching the job's status — its cursor/resolved/result from every prior successful step is already durably saved, so the next tick resumes it. Only `commitImport`'s own try/catch (e.g. `WATCHLIST_LIMIT_REACHED`) marks a job genuinely `failed`.

Each resolved chunk **commits its own `ratings`/`watchlistItems` immediately** via `worker/src/import/commit.js` (mapping that chunk's newly-resolved `filmKey`s through `ratingsSrc`/`watchlistSrc`) rather than waiting for a separate final commit — so the profile fills in gradually as the import progresses instead of staying empty until 100% resolved. `commitImport` returns the `watchlistId` it used/created; a chunk that creates a new watchlist persists that id onto `job.payload` so later chunks add to the same list instead of creating a duplicate one each time. `job.result` accumulates across chunks and `resolve_cursor >= total` takes status straight `resolving → done` (no separate `committing` phase for new jobs — a `committing`-status row from before this change is still handled by a legacy fallback branch in `advanceJob`). `POST /api/import/jobs` also calls `kickstartJob()` via `waitUntil` right after inserting the row — one step, in-process, no HTTP call — so the UI shows real progress immediately instead of waiting for the first cron tick. A full import still takes low minutes rather than seconds; going faster than that on the Free plan would need Durable Objects (Workers Paid).

---

## Migration History

| # | File | What it adds |
|---|---|---|
| 001 | `audit_events` | Creates `audit_events` table |
| 002 | `audit_user_follow_triggers` | DB triggers: write audit rows on follow/unfollow |
| 003 | `profile_referral_columns` | Adds `referral_code` and referral columns to `profile` |
| 004 | `subscription_tables` | Creates `user_subscriptions`, `reward_codes`, `reward_code_claims`, `referrals` |
| 005 | `subscription_functions` | DB functions: `apply_tier_upgrade`, `check_and_complete_referral`, `get_effective_tier` |
| 006 | `profile_insert_trigger` | Auto-assigns early-adopter Premium to first 5,000 users on `profile` insert |
| 007 | `follow_limit_trigger` | Enforces per-tier follow count limits at DB level |
| 008 | `referral_rewards` | Adds referral reward distribution logic |
| 009 | `subscription_rls` | RLS policies for subscription tables |
| 010 | `protect_sensitive_columns` | REVOKE + BEFORE UPDATE trigger: blocks user self-modification of `role`/`referral_code` |
| 011 | `username_change_limit` | Rate-limits username changes |
| 012 | `ea_banner_dismissed` | Adds `ea_banner_dismissed` column to `user_subscriptions` |
| 013 | `analytics` | Creates analytics tables + `track_presence`, `track_page_view`, `track_content_click` RPCs |
| 013b | `analytics_rollback` | Rollback for migration 013: drops analytics tables and RPC functions |
| 014 | `announcements` | Creates `announcements` table |
| 015 | `announcements_archive_tracking` | Adds `archived_by`, `archived_at` columns for archive audit trail |
| 016 | `watchlists` | Creates `watchlist` and `watchlist_item` tables with RLS and `enforce_watchlist_limit` trigger |
| 017 | `ratings_and_profiles` | Creates `user_rating`, `profile_favourite`; adds `profile.bio`; RLS; `get_profile_genre_stats(UUID)` and `get_limit_status(UUID)` functions |
| 018 | `security_hardening` | `SET search_path` on tier/watchlist functions; REVOKE analytics RPCs from anon/authenticated |
| 019 | `drop_analytics` | Drops analytics tables and `track_*` RPCs (product analytics removed from app) |
| 020 | `social_observe` | Social features: user "observe" (follow) with public/private accounts, blocking, notifications; adds RLS tables and SECURITY DEFINER RPCs for visibility gating |
| 021 | `profile_share_setting` | Adds `setting_allow_profile_share` boolean column to `profile` table |
| 023 | `audit_log_retention` | Enables `pg_cron` extension; schedules daily cleanup of `audit_events` rows older than 90 days (GDPR compliance) |
| 024 | `account_deletion_hardening` | Adds `ON DELETE CASCADE` to `user_followed_movies` and `user_followed_shows` FKs; adds trigger to delete audit_events on profile deletion |
| 025 | `marketing_email_opt_in` | Adds `email_marketing_opt_in` boolean column to `profile` table for GDPR-compliant product announcement opt-in |
| 026 | `handle_new_user_trigger` | Updates `handle_new_user()` function to copy `email_marketing_opt_in` from auth metadata to profile (persists registration opt-in checkbox value) |
| 027 | `username_nullable` | Drops NOT NULL on `profile.username` so OAuth signups succeed. Google/GitHub metadata has no `username` key, so the trigger was inserting NULL into a NOT NULL column → "Database error saving new user". NULL username is detected by the frontend as `needsUsernameSetup = true` and gates the user to `/complete-username`. Also nullifies the one stuck user who had `username = ''`. |
| 028 | `date_of_birth_nullable` | Drops NOT NULL on `profile.date_of_birth`. Same root cause as 027 — OAuth metadata has no `date_of_birth`, so the trigger still failed after 027. OAuth users provide their DOB on the `/complete-username` page. |
| 029 | `tmdb_ids` | **TMDB-live migration, Phase 2 (applied 2026-09-03, additive).** Adds `media_type`/`tmdb_id` (+ `tmdb_show_id`/`season_number`/`episode_number` for season+episode ratings) to `user_rating`, `watchlist_item`, `profile_favourite`, `user_followed_movies`, `user_followed_shows`; backfills all from the content tables (0 unmapped). New plain-unique indexes `*_media_uniq` / `*_profile_tmdb_uniq` for PostgREST onConflict. Adds `get_activity_feed_v2(int,int)` (content-join-free; distinct name to avoid overload ambiguity with the all-default-arg 3-arg version). Unschedules the stale `cleanup-analytics` pg_cron job. **Nothing dropped — old columns/CHECKs/indexes/functions all intact.** |
| 030a | `drop_xor_checks` | **Applied 2026-09-03.** Drops `user_rating_one_media` / `watchlist_item_one_media` / `profile_favourite_one_media` CHECKs so the new frontend can write `(media_type, tmdb_id)`-only rows. Split from 030 for Phase 3 dev testing; old frontend unaffected. |
| 030 | `swap_functions` | **Applied 2026-09-03 (cutover).** `CREATE OR REPLACE` `get_community_rating_stats` / `get_observed_ratings_for_entity` / `audit_user_follow_change` to key on `tmdb_id`. `030_swap_functions_down.sql` reverses it (rollback path until 031). |
| 031 | `clear_content` (**applied**) | Re-backfill stragglers, NOT NULL + replacement CHECKs, **drop the old id columns** (`user_rating.movie_id`/`show_id`/`season_id`/`episode_id`, etc. — their FKs would block the truncate), drop `get_activity_feed(int,int,bool)` + `get_profile_genre_stats`, rename `get_activity_feed_v2` → `get_activity_feed`, then **`TRUNCATE … CASCADE` the 15 mirror tables** (`movie`/`show`/`season`/`episode`/`person`/`person_aka`/`genres`/`department`/`job`/`*_credits`/`*_genre`/`script_logs`) — schema/indexes/RLS/`tmdb_id` constraints kept as empty scaffolding, ~1.3 GB reclaimed. Irreversible for the row data (but it's all re-fetchable from TMDB). |
| 032 | `locale_and_watch_settings` | Adds `setting_language`, `setting_title_mode`, `setting_region`, `setting_watch_regions`, `setting_watch_providers` to `profile` (with format CHECKs). Purely additive; no RLS change needed — `profile_update_own` already covers the whole row and 010's REVOKE only touches `role`/`referral_code`. |
| 033 | `profile_avatars` | Adds `avatar_type`/`avatar_poster_media_type`/`avatar_poster_tmdb_id`/`avatar_poster_path`/`avatar_upload_path` to `profile`. New `guard_profile_avatar_tier` BEFORE UPDATE trigger (same pattern as 010) blocking `avatar_type='upload'` below Pro. Creates the public `avatars` Storage bucket (5MB limit, image/jpeg\|png\|webp) with `storage.objects` RLS scoped to `bucket_id='avatars'` (insert/update require the caller's own `${uid}/` folder + Pro+ tier via `get_effective_tier`; delete needs only the own-folder check). Drops + recreates `search_profiles`/`get_observers`/`get_observing` (return-type change) to add `avatar_type`/`avatar_poster_path`/`avatar_upload_path` to their output. |
| 034 | `watch_providers_tier_gate` | New `guard_profile_watch_providers_tier` BEFORE UPDATE trigger (same pattern as 033) blocking a non-empty `setting_watch_providers` below Pro. `setting_watch_regions` is unaffected — still open to every tier. |
| 035 | `home_row_preferences` | Adds `setting_home_row_order`/`setting_home_hidden_rows` (`TEXT[]`, ≤20 each) to `profile` — which home-page rows show and in what order. Empty order = app default (`Frontend/src/lib/homeRows.js` `DEFAULT_HOME_ROW_ORDER`); no tier gate, free for every user. |
| 036 | `blur_nsfw_posters` | Adds `setting_blur_nsfw_posters` (`BOOLEAN`, default `true`) to `profile` — blur nsfw-flagged posters wherever they appear as cards. Only meaningful with `setting_display_adult_content` on. |
| 037 | `show_adult_tab` | Adds `setting_show_adult_tab` (`BOOLEAN`, default `false`) to `profile` — separate opt-in for the hidden "Adult" header tab + `/adult` page, on top of the general adult-content switch. Never effective unless `setting_display_adult_content` is also true. |
| 038 | `watch_log` | **Applied 2026-09-05.** New `watch_log` table (`profile_id`, `media_type` movie\|show, `tmdb_id`, `watched_at` date, `created_at`) — one row per (re)watch, replacing `watchlist_item.watched` as the source of truth for "is this watched". Own-rows RLS (`profile_id = auth.uid()`), no uniqueness constraint (rewatches are multiple rows). See "Rewatch diary" below. |
| 039 | `rating_history` | **Applied 2026-09-05.** New `user_rating_history` table (`profile_id`, `media_type`, `tmdb_id`, `value`, `changed_at`) + `log_user_rating_change()` SECURITY DEFINER trigger (`AFTER INSERT OR UPDATE ON user_rating`, same convention as `audit_user_follow_change` from migration 002) that logs the initial rating and every later value change. Keyed on `(profile_id, media_type, tmdb_id)`, not a FK to `user_rating.id`, so history survives clear-then-re-rate (which deletes and later re-inserts a new row with a new id). Clearing a rating is not itself logged. Own-read-only RLS — clients have no INSERT/UPDATE/DELETE policy; only the trigger writes. |
| 040 | `backfill_watch_history` | **Applied 2026-09-05, one-time data backfill (idempotent, re-runnable).** Both 038 and 039 shipped after ratings already existed, so every pre-existing rating had zero rows in each — `INSERT … SELECT … WHERE NOT EXISTS` populates one `watch_log` row per existing movie/show rating (dated to that rating's own `created_at`, not "today") and one `user_rating_history` baseline row per existing rating of any media type (so a first post-migration change correctly produces 2 history rows, not 1). Season/episode ratings are skipped for the `watch_log` half — there's no single retroactive "the show is watched" moment to assign without knowing whether every season/episode was ever rated. 803 watch_log + 837 history rows backfilled. |
| 041 | `rating_history_own_delete` | Adds a `FOR DELETE ... USING (profile_id = auth.uid())` policy to `user_rating_history` (migration 039 only granted clients SELECT — writes were trigger-only). Lets `RatingHistoryPanel.jsx` remove individual history entries; purely edits the historical record, the live `user_rating.value` is untouched. |

| 042 | `rls_audit_fixes` | **Applied 2026-09-05.** RLS/access-control audit: `REVOKE EXECUTE … FROM anon, authenticated` on the trigger functions 033/034/039 left callable, plus `handle_new_user` and `clean_audit_events_on_profile_delete`; drops the `reward_codes` "active codes read" policy (009) that let any user list live promo codes. See the 2026-09-05 RLS audit entry in Recent Fixes. |
| 043 | `profile_banner` | **Applied 2026-09-05.** Adds `banner_favourite_position` (SMALLINT 1–5, NULL = first favourite) and `banner_crop` (JSONB `{x,y,width,height}` in percent of the source image, NULL = centred) to `profile` — which favourite's artwork backs the profile banner and how it's cropped. Additive; covered by the existing `profile_update_own` policy. |
| 044 | `audit_coverage` | **Applied 2026-09-05.** Widens `audit_events` with `status`/`target_user_id`/`source` (`worker`\|`db`\|`auth`) + 3 indexes. Adds one generic `SECURITY DEFINER` row trigger `audit_row_change()` attached to `user_rating`, `user_rating_history`, `watch_log`, `watchlist`, `watchlist_item`, `profile_favourite`, `user_observe`, `user_block`, `user_banner_dismissals` — one row per insert/update/delete with a real semantic action name (`rating_set`, `watchlist_item_added`, `observe_accepted`, …). Adds `audit_profile_change()` (`AFTER UPDATE ON profile`) emitting one row **per changed group**, never the whole row (username/dob/role/avatar/bio/banner/marketing/privacy/share/adult-content/adult-tab/nsfw-blur/locale/watch-settings/home-rows), plus `account_deleted` on soft-deletion (`delete_account()` sets `deleted_at`; the row is never hard-deleted, so 024's `AFTER DELETE` cleanup never fires in practice). Statement-level `audit_notifications_cleared()` logs one summary row per bulk notification clear instead of one per row. `audit_skip()`/`audit_write()` helpers; `SET LOCAL watchpapa.audit_skip = '1'` lets a caller suppress the row triggers for a bulk write (the Worker's import-commit route uses this and logs its own one-line summary via `auditLog()` instead). Pins `search_path` on 024's `clean_audit_events_on_profile_delete`. All new functions are `SECURITY DEFINER` with `EXECUTE` revoked from `anon`/`authenticated`. Companion Worker changes: `auditLog()` middleware now defaults to recording **no** body fields (an explicit allowlist is required) and also records `status`/`source='worker'`/`target_user_id`; applied to all 16 previously-unaudited routes (every admin route, `announcements.js`, `import.js`). New `auditActions.js` registry (~65 actions) backs `GET /api/admin/audit-log/actions`, the `/admin/audit-log` filters (400 on an unknown `action`/`source`), and a new read-only `GET /api/admin/audit-log/auth` tab over `auth.audit_log_entries` (Supabase's own sign-in/out/OAuth/recovery/deletion log). |
| 045 | `fix_audit_notifications_cleared` | **Applied 2026-09-05, hotfix for 044.** `audit_notifications_cleared()` used `min(recipient_id)` as its actor fallback; Postgres has no `min()` aggregate for `uuid`, so every bulk notification-clear raised `function min(uuid) does not exist` and rolled back. Replaced with `(array_agg(recipient_id))[1]`. |
| 046 | `bottom_tab_middle_preference` | **Applied 2026-09-05.** Adds `setting_bottom_tab_middle` (`'search'`\|`'services'`, default `'services'`) to `profile` — which control shows in the phone bottom tab bar's middle slot. Only takes effect for Pro+ accounts (My Services is a Pro feature); everyone else always sees Search regardless of the stored value. Extends migration 044's `audit_profile_change()` with a `bottom_tab_preference_changed` clause. |
| 047 | `tier_rewards` | **Applied 2026-09-08.** New `public.tier_reward` table — the per-recipient ledger for admin bulk tier rewards (`POST /api/admin/tier-rewards`). Columns `profile_id`/`batch_id`/`tier`/`duration_days`/`expires_at`/`message`/`granted_by`/`acknowledged_at`; partial index on unacked rows. Own-read RLS (`profile_id = auth.uid()`), **no** client write policy — the Worker inserts via the pooler role; `acknowledge_tier_rewards(p_ids BIGINT[] DEFAULT NULL)` SECURITY DEFINER RPC (mirrors `mark_notifications_read`) is the only client write, `EXECUTE` to `authenticated` only. Widens `notification_type_check` to allow `'tier_reward'`. `tier_reward_notify()` SECURITY DEFINER `AFTER INSERT` trigger drops one actor-less `tier_reward` notification per reward row. The actual subscription write still goes through `apply_tier_upgrade` (migration 005) — upgrade-only, so recipients already on an equal/higher effective tier are skipped and get no ledger row. New audit action `admin_tier_reward` (`worker/src/auditActions.js`). |
| 048 | `import_jobs` | New `public.import_job` table (see schema above) — the queue behind the background CSV import. Own-read RLS; the Worker writes via the pooler role and the Cron Trigger advances rows. |

| 049 | `profile_timezone` | **Applied to the live database on 2026-12-04** (rollback: `049_profile_timezone_down.sql`, tested against the throwaway Postgres: 049, rollback, 049 again). `profile.timezone text NOT NULL DEFAULT 'Europe/Berlin'` (existing rows get the default), `BEFORE INSERT OR UPDATE OF timezone` trigger `profile_check_timezone()` rejects names not in `pg_timezone_names` (`INVALID_TIMEZONE`; the client can write this column). `local_date(instant, timezone)` = the calendar date of an instant in a zone. `watch_log.watched_at` loses its column default (a `BEFORE INSERT` trigger cannot tell an omitted date from an explicit one while a default fills it in first — proved with a probe), and `BEFORE INSERT` trigger `watch_log_set_local_date()` (`SECURITY DEFINER`, fixed `search_path`) fills a missing date with today in the profile's timezone and rejects a later date (`WATCHED_AT_IN_FUTURE`). It is `BEFORE` and the audit trigger of 044 is `AFTER`, so the audit row records the final date. 25 tests against a throwaway Postgres (`worker/test/db/`). **Before applying:** check migration 010's column grants for `timezone` (can a client write it?), check `audit_profile_change()` (should a timezone change be audited?), and apply with the Supabase MCP like the others. The frontend has no timezone setting yet; until one exists everybody has the default. |
| 050 | `purge_deleted_accounts` | Applied to the live database 2026-12-08 (rollback: `050_purge_deleted_accounts_down.sql`). `purge_deleted_accounts()` (`SECURITY DEFINER`, only the `pg_cron` job `purge-deleted-accounts`, daily 02:30 UTC) deletes the `auth.users` row of accounts closed more than 29 days ago, so everything cascades, plus their rows in `audit_events` and `auth.audit_log_entries`. `referrals.referred_id` becomes nullable (`ON DELETE SET NULL`): rewarded invites stay without a name. `announcements.author_id` / `archived_by` become `ON DELETE SET NULL`. Adds the `avatars_select_own` storage policy. Tests: `worker/test/db/accountPurge.test.js`. The browser removes a user's photos before `delete_account()` (`Frontend/src/lib/accountDeletion.js`). |
| 051 | `watch_log_ranges` | **Applied 2026-12-08** (rollback: `051_watch_log_ranges_down.sql`, which deletes season, episode and unfinished watches). `watch_log` takes seasons and episodes (`tmdb_show_id`, `season_number`, `episode_number`) and a `started_at` for shows and seasons; `watched_at` may be empty while still watching; `is_undated` is a watch with no day at all. Date trigger also on update; changes of days audited as `watch_updated`. Tests: `worker/test/db/watchLogRange.test.js`. |
| 052 | `title_notifications` | `notification` gains title columns, `detail` and `deliver_at` (hidden until due); `get_notifications` takes `p_types`; three `setting_notify_*` switches; tables `notification_mute`, `notification_sent`, `title_check`, `title_offer`. Apply before pushing the code. |
| 053 | `own_account_functions` | `get_limit_status`, `record_login_day` and `can_view_ratings` serve the caller only; `anon`/`authenticated` lose `TRUNCATE`, `REFERENCES`, `TRIGGER` and `MAINTAIN` on every table, new ones included |
| 054 | `stopped_show` | Table `stopped_show` (own rows, RLS), emptied for a show by a trigger when a watch of it is logged; audit actions `show_stopped`/`show_resumed` |

To add the next migration: create `Backend/src/db/migrations/055_<name>.sql`, apply via `mcp__claude_ai_Supabase__apply_migration`.

---

## Subscription & Role Reference

**Subscription tiers** (enforced by `get_effective_tier(profile_id)` RPC — never trust raw `tier` column alone):

| Tier | Show follows | Movie follows | Notes |
|---|---|---|---|
| `free` | 3 | 1 | Default when no `user_subscriptions` row |
| `premium` | 10 combined | 10 combined | Early adopters (first 5,000) get this for life via migration 006 trigger |
| `pro` | 100 | 100 | |
| `pro_plus` | 100 | 100 | Same as pro; placeholder for no-ads |
| `god` | unlimited | unlimited | Admin-only grant, never expires |

**Profile stats visibility** (based on profile *owner's* tier — viewer's tier does not matter):

| Stat | Free | Premium | Pro / Pro+ |
|---|:---:|:---:|:---:|
| Total ratings, avg, own distribution histogram | ✓ | ✓ | ✓ |
| Genre breakdown | locked | ✓ | ✓ |
| Decade breakdown | locked | locked | ✓ |
| Monthly activity heatmap | locked | locked | ✓ |

Locked widgets show **fake seeded data** under a blur overlay + upgrade CTA (not a spinner, not blank — real data never fetched).

**Watchlist limits per tier** (enforced by `enforce_watchlist_limit` DB trigger):

| Tier | Max watchlists |
|---|---|
| `free` | 1 |
| `premium` | 3 |
| `pro` / `pro_plus` | 10 |
| `god` | unlimited |

**Profile roles:**

| Value | Label | Access |
|---|---|---|
| `0` | User | Standard authenticated access |
| `3` | Editor | Can create/edit/archive announcements (`requireEditor` passes 3 or 4) |
| `4` | Admin | Full admin panel + all `/api/admin/*` routes (`requireAdmin` requires exactly 4) |

---

## Auth Flow

**Frontend (`App.jsx`):**
- Boot: `supabase.auth.getSession()` → `supabase.auth.getUser()` (validates token); then `onAuthStateChange` keeps state live.
- New users with no `profile.username` are gated to `/complete-username` before any other protected route.
- Content preferences (`showAdult`, language, title mode, region, watch regions/providers) live in `features/preferences/PreferencesContext.jsx` — `PreferencesProvider` wraps the route tree (extracted into `RouteTree` in `App.jsx` so it can consume the context App itself renders), seeded from the same profile fetch, remounted via a `key={session?.user?.id}` on sign-in/out. `usePreferences().update(partial)` writes straight to `profile` and updates every consumer immediately — fixes the old bug where toggling adult content in Settings needed a reload to take effect. `showAdult` is still passed down as a prop from `RouteTree` to match existing page signatures.
- Storage is consent-aware: `localStorage` if cookie consent accepted, `sessionStorage` otherwise.
- **Breached-password check (client-side).** Supabase's own HIBP protection is Pro-only, so `lib/pwned.js` does it in the browser: SHA-1 → send only the first 5 hex chars to `api.pwnedpasswords.com/range/` (`Add-Padding: true`, HIBP allows that header + any origin via CORS) → match the suffix locally, ignoring padding rows (count 0). **Fails open** (3 s timeout, any error/non-2xx ⇒ allowed). It runs in `RegisterForm.goNext` (step 1, so the user hears about it before step 2) and again inside `features/auth/lib/passwordAuth.js` (`signUpWithPwnedCheck` / `updatePasswordWithPwnedCheck`, called by `useAuth`) which is the single choke point for every password write; `tests/unit/useAuth-guard.test.js` fails if any other file calls `auth.signUp` / `auth.updateUser({password})` directly. Not server-enforced: someone calling Supabase's API directly with the anon key bypasses it (accepted at this scale).

**Auth UI (2026-09 redesign, phase 2)** — `features/auth/components/`:
- Every form renders inside `shared/AuthCard.jsx` (one shell: 440px, `width="md"` = 520px, `noValidate` form when `onSubmit` is passed). Shared pieces: `shared/PasswordField.jsx` (show/hide toggle on every password input, `showPolicy` renders the live checklist), `shared/OAuthButtons.jsx` (Google/GitHub with one shared pending state), `shared/StepIndicator.jsx`, `shared/ProfileDetailsFields.jsx` (username · date of birth · optional referral code · terms + marketing consent · adult-content `Switch` once the DOB says 18+).
- **Register is a 2-step wizard** (`RegisterForm.jsx`): step 1 email + password + repeat (or OAuth) → step 2 `ProfileDetailsFields`. Values persist across steps; `signUp` only fires on the final submit; an "email already in use" error drops back to step 1 with the error on the email field. Then `/verify-email?email=&sent=1` (the `sent` flag starts the 30s resend cooldown and shows the "we sent a code" note).
- `CompleteUsernameForm.jsx` (OAuth users with no username/DOB) is the same step-2 fields (`showReferral={false}`, `showAdultSwitch`) writing `profile.upsert` as before, now with per-field errors.
- `VerifyEmailForm.jsx`: the address is shown in a "Sent to" block with a "Not you?" action that makes it editable (resend goes to the corrected address); the cooldown only counts down after a send. `ForgotPasswordForm.jsx` has two explicit states (request → sent: OTP entry, resend, change email). `ResetPasswordForm.jsx` uses the same password policy as register and shows a proper "Reset link needed" state (link to `/forgot-password`) when there is no recovery session.
- One policy/validator set in `lib/validate.js`: `validateEmail`, `validatePassword` + `getPasswordPolicyStatus` + `PASSWORD_RULES` (≥8, lower, upper, digit, symbol — Reset was "≥8 only" before), `validateUsername`, `validateMinAge`, `isAdult`/`ageFromDate` (replaces the three inline age calculations), `maxDateOfBirth`. Referral/gift-code application is one helper, `features/auth/lib/applyPendingPromoCode.js` (`applyPromoCode`, `stashPendingPromoCode`, `applyPendingPromoCode`) instead of three copies.
- All six auth pages set `<PageHead noindex>`. `AuthLayout` caps the logo at 200–300px; `layout/PosterWall` fills its box with 4 to 6 poster columns and pauses under `prefers-reduced-motion`. `components/ui/Input.jsx`/`FormField.jsx` are now generic form primitives (44px+ inputs, `hint`/`required`/`optional`, `aria-invalid` error styling) rather than auth-only styling.

**Worker (per-request), `worker/src/auth.js`:**
- `requireAuth`: verifies the Bearer JWT **locally** against the Supabase JWKS (`jose`, ES256; issuer `${SUPABASE_URL}/auth/v1`, audience `authenticated`). No network round-trip. Sets `c.get('user') = { id: sub, email }`.
- `requireAdmin`: `SELECT role FROM public.profile WHERE id = $1` over Hyperdrive; requires `role = 4` (int8 is parsed as a JS number — see `db.js`).
- `requireEditor`: same, `role IN (3, 4)`.

---

## TMDB Content Architecture

**No mirror.** All movie/show/season/episode/person/credit/genre data is fetched **live from TMDB v3** by the Worker (`worker/src/tmdb/client.js` → `fetch(url, { cf: { cacheEverything, cacheTtl } })`, per-endpoint TTLs 6h–7d) and normalized (`normalize.js`) into the exact field names the UI reads — `id === tmdb_id`, season/episode `still_path` aliased to `poster_path`, `aggregate_credits` roles[]/jobs[] flattened.

- **Detail:** `GET /api/content/{movie,show,season,episode,person}/:id`
- **Browse:** `GET /api/content/{list/:kind,discover/:type,genres}` — `movies-top-rated`/`shows-top-rated` are **served through `/discover/*`** (`tmdb/discover.js` `discoverParams`/`runDiscover`, shared by `/list/:kind`, `/discover/:type`, and the coming-soon/"available on your services" fetches) rather than TMDB's list endpoints, because those ignore `include_adult` and have no keyword-exclusion param. **`movies-popular`/`shows-popular` are backed by TMDB's `/trending/{movie,tv}/day` feed** (not `/discover?sort_by=popularity.desc` — that sort is a slow-moving average that stays near-identical for days; `/trending` genuinely rotates daily), and fall back to the Worker-side `filterNsfw()` post-filter since `/trending` has no keyword param. Other kinds map straight to a TMDB list path in `lists.js`.
- **Upcoming movies in a region.** TMDB's `release_date.gte` with a region also matches films released there before and lists them under that old date (re-releases, limited releases going wide). `runDiscover()` looks up `/movie/{id}/release_dates` for each such card (at most 20, no retries), dates it by the title page's rule (`pickRegionalRelease`) and keeps it only if that date is still to come.
- **Show status backfill.** TMDB's list/discover/recommendations responses never include a show's `status` (or `in_production`/`last_air_date`) — that only exists on the full `/tv/{id}` detail payload. Without it, `lib/followGate.js` `showFollowBlock()` on the frontend can't detect an ended/canceled show, so "Follow" stayed clickable even on something already finished. `tmdb/discover.js` `backfillShowStatus(env, cards, language, maxChecks)` fixes this with one extra `/tv/{id}` lookup per show card missing `status` (edge-cached at `TTL.show` — cheap after the first cold hit for a popular title), capped by the wrangler var `SHOW_STATUS_BACKFILL_MAX` (default 20). Called from `runDiscover()` (covers every discover-backed row) and the non-discover `/list/:kind` branch (`shows-on-the-air`/`shows-airing-today`) and `/api/content/recommendations` (capped to the 24 displayed results, reusing the already-fetched full detail for the provider-filtered list instead of a second lookup).
- **Card hydration:** `POST /api/content/batch` `{items:[{type,id,showId?,seasonNumber?,episodeNumber?}]}` → `{cards, missing}` — used to attach title/poster/date/genres to user-data rows (`user_rating`, `watchlist_item`, favourites, follows) that store only `(media_type, tmdb_id)`. Frontend: `features/content/hooks/useContentBatch.js` + `lib/keys.js`.
- **Calendar:** `POST /api/content/releases` `{showIds,year,month}` → episode air dates for followed shows (bounded ≤3 TMDB calls/show).
- Free-plan caps (50 subrequests / 10 ms CPU per request) are `wrangler.jsonc` `vars` (`BATCH_MAX`, `BATCH_SUBREQ_BUDGET`, `RELEASES_MAX_SHOWS`, `SITEMAP_PAGES`, `IMPORT_CHUNK_MAX`, `RECOMMENDATIONS_*`, `SHOW_STATUS_BACKFILL_MAX`).
- **Sitemaps** (`worker/src/routes/sitemap.js`): built from TMDB popular + top-rated list pages, cached 24h. `Frontend/public/_redirects` 301s `/sitemap*.xml` → `api.watchpapa.tv`.

The 15 mirror tables still exist as **empty scaffolding** (migration 031 `TRUNCATE`d them, kept schema/indexes/RLS/`tmdb_id` constraints). Nothing reads or writes them.

### Content locale (language / title mode / region)

- `worker/src/tmdb/client.js` `buildUrl(path, params, apiKey, language)` sets `api_key`, then `language` (default `en-US`), then `params` — **that order is load-bearing**: Cloudflare's edge cache keys on the full URL, so a distinct `language`/any `params` key naturally partitions the cache with zero extra work. Never add `region` to a non-window TMDB call (tv/person/season/episode) — it would fragment those caches for nothing; `region` only matters where TMDB itself uses it (movie discover/list-window endpoints) or where the Worker picks a date out of an already-fetched `release_dates` payload.
- `worker/src/tmdb/locale.js` `readLocale(c)` parses/validates `lang`/`region`/`native`/`include_adult`/`providers` off the request (see API Route Map above) into `{ language, region, native, includeAdult, providers }`, passed to `tmdbFetch(..., { language })` and to every `normalize.js` function as its trailing `opts`.
- **Native-title mode** (`opts.native`, an ISO 639-1 code): `tmdb/fields.js` `pickTitle()` swaps the display title for TMDB's `original_title`/`original_name` when `original_language === native` — e.g. a Polish user in "original titles for my language" mode sees Polish films with their Polish title and everything else in English. The Frontend derives this: title mode `native_original` sends `lang=en-US&native=<language's ISO 639-1 part>`; `translated` sends `lang=<language>` only.
- **Missing translations:** TMDB falls back `title`→`original_title` automatically, but returns `overview`/`tagline` as **empty strings** with no fallback. Movie/show detail routes do one extra en-US `tmdbFetch` (same `append_to_response` shape as the batch route, so it shares that cache entry) to fill `overview`/`tagline` when the requested language came back empty, flagged `overview_fallback: "en-US"` on the response.
- **Regional release dates:** movie detail + movie `/batch` cards append `release_dates`; `tmdb/regional.js` `pickRegionalRelease()` picks the earliest date for the user's `region` preferring theatrical (type 3) > limited theatrical (2) > digital (4) > TV (6). Movie payloads expose `release_date` (TMDB primary, unchanged), `release_date_regional` (or `null`), and `release_date_effective` (regional ?? primary) — `lib/followGate.js` and the "Not yet released" gates use the effective date. List/discover card rows have no per-item `release_dates` append, so their `date` stays the TMDB primary date.
- **Frontend plumbing:** `features/preferences/PreferencesContext.jsx` derives `{ lang, region, native }` from the user's saved preferences and calls `lib/api.js` `setContentLocale()` **synchronously during the provider's render** (not in a `useEffect` — that would race the first content fetch under the stale/default locale). `apiFetch()` appends `lang`/`region`/`native` to every `/api/content*` and `/api/search*` request automatically. Because that happens inside `apiFetch` rather than in each hook's own path-building, `features/content/hooks/useContent.js` and `useContentBatch.js` prefix their module-level caches with `usePreferences().localeKey` (`useContent`: `` `${localeKey}|${path}` ``; `useContentBatch`: `` `${localeKey}:${cardKey}` ``) so a locale switch can't serve stale-language data back out of those caches.

### Watch providers ("Where to watch")

- Movie/show detail + `/batch` append `watch/providers`; `tmdb/watchProviders.js` `compactWatchProviders()` reshapes TMDB's ~50-region payload into `{ providers: {id:{name,logo_path}}, regions: {ISO:{link,flatrate:[ids],rent:[ids],buy:[ids],free:[ids],ads:[ids]}} }` — provider metadata is deduped once instead of repeated per region.
- New routes `GET /api/content/watch/regions` and `GET /api/content/watch/providers?type=movie|tv|all&region=` wrap TMDB's `/watch/providers/{regions,movie,tv}` for the Settings pickers (`features/preferences/hooks/useWatchProviderCatalog.js`).
- `components/detail/WhereToWatch.jsx` renders the panel on `MoviePage`/`ShowPage` (region tabs from the user's `setting_watch_regions` — open to every tier). `features/content/hooks/useMediaBrowse.js` (`/movies`/`/shows`) and `features/home/hooks/useHomeData.js` (`/`, row titled "Popular on your services") both add an "Available on your services" row via `/discover/:type?with_watch_providers=&watch_region=&with_watch_monetization_types=flatrate|free|ads`, shown only once the user has picked providers — which, being Pro+ only (below), means the row itself is implicitly Pro+ only with no extra gating needed at the row level. The full `/my-services` page (`MyServicesPage.jsx` + `features/myServices/hooks/useMyServicesPageData.js`) is the dedicated version of that same row set — Popular, Top rated (`sort=rated`), Suggested for you, and one "Popular on `<service>`" row per provider the user picked (each just that single provider's id in `with_watch_providers`, not personalized — same discover mechanism as Popular, not the recommendations engine) — gated the same way (Pro+ + at least one provider/region picked, else an upgrade/setup prompt). Provider names for those row titles come from `useWatchProviderList(region)` (same catalog hook Settings uses).
- **Choosing specific providers ("My streaming services" in Settings, `setting_watch_providers`) is Pro/Pro+/God only** — watch **regions** stay open to everyone (migration 034 `guard_profile_watch_providers_tier` trigger; `SettingsPage.jsx` shows an upgrade prompt instead of the provider grid below Pro). Browsing a region's full "Where to watch" listing was never gated — only marking *which* providers are yours (highlighting + the "Popular on your services" / "Suggested on your services" home rows) is.
- **JustWatch attribution is mandatory** per TMDB's terms — every surface showing provider data (Settings provider grid, `WhereToWatch`) credits JustWatch (`lib/constants.js` `JUSTWATCH_ATTRIBUTION_URL`).
- **No subtitle/audio-language data is available.** TMDB's watch-provider integration (sourced from JustWatch) only returns `{provider_id, provider_name, logo_path, display_priority}` per region/bucket — nothing about which language tracks a given platform offers for a given title in a given region. That data isn't exposed by TMDB's free API at all (JustWatch's own paid Partner API has it, TMDB's integration doesn't). Not implementable without a different, paid data source.

### Recommendations ("Suggested for you")

No collaborative-filtering/ML infrastructure of our own — candidates come from TMDB's own per-title `/movie/{id}/recommendations` and `/tv/{id}/recommendations` (TMDB staff recommend these over `/similar`, which is just genre/keyword matching, not behaviour-based).

- `POST /api/content/recommendations` (`worker/src/content/recommendations.js`): the client sends `items` (seed titles — up to `RECOMMENDATIONS_MAX_SEEDS`, default 6) and `exclude` (titles to never surface). For each seed the Worker fetches TMDB's `/recommendations`, tallies how often each candidate appears across seeds, ranks by `hits` then `popularity`, drops anything in `exclude` or (unless `include_adult`) NSFW, and returns the top 24 as cards. Optional `providers`/`watchRegion` additionally return `resultsOnMyServices`: the same ranked candidates, checked one at a time (bounded by `RECOMMENDATIONS_PROVIDER_CHECK_MAX`, default 15 — kept low enough that seeds + show-status backfill + this always stay under the Free-plan 50-subrequest ceiling in one request) via a `watch/providers`-appended detail fetch, kept only if one of `providers` appears in that region's `flatrate`/`free`/`ads` buckets. That detail fetch (not the list-shaped seed data) is also what backs each card in `resultsOnMyServices`, so it already carries an accurate `status`.
- **Ranking blend (2026-10, `worker/src/tmdb/recommend.js`):** the client sends its whole seed pool (≤20, each with `weight` = rating, watched-unrated = 6); the Worker **weighted-random samples** `RECOMMENDATIONS_MAX_SEEDS` (now 6) per request, so rows rotate instead of freezing on the same top-N. Per type it builds a genre taste profile from the seeds' recommended candidates (`genre_ids`, scaled by seed weight), then adds one `/discover/{movie|tv}?with_genres=<top 3, OR>&sort_by=popularity.desc` call per type (≤2 extra subrequests) so currently-popular titles in the user's taste enter the pool. Score = Σ(seed weight/10 for seeds that recommended it) + 1.2·genre overlap + 0.8·log-popularity + ±0.15 jitter. Keywords aren't used (list-shaped TMDB items only carry genre ids; keyword ids would cost a detail fetch per candidate). Subrequest budget unchanged: 6 seeds + 2 discover + ≤24 status backfill + ≤15 provider checks ≈ 47.
- **Response is per-user and never edge-cached** (`Cache-Control: private`) — but the underlying per-seed TMDB `/recommendations` calls ARE cached the normal way (keyed on id+language via `tmdbFetch`), so an overlapping seed pool across users/requests still hits a warm cache.
- Seeds + exclusions come from the Frontend, which already has this data: `features/home/hooks/useSuggestionSeeds.js` — seeds are the user's own ratings ≥6/10 (best first, ≤10) plus watched-but-unrated watchlist items (≤10); exclude is every rated, watchlisted, or followed movie/show (so nothing already known is "suggested"). Movie/show ratings only feed seeds — season/episode ratings aren't used as seeds (v1 scope), but a show rated only via seasons/episodes (never the show itself) is still added to the exclude list once every real season is covered (all seasons rated, or every episode in each season rated) — checked via a capped (`MAX_COMPLETION_CHECKS`=15) per-show `/api/content/show/:id` lookup against the user's `user_rating` season/episode rows.
- `features/home/hooks/useHomeData.js` calls the endpoint once seeds are ready, passing `providers`/`watchRegion` only when the user has picked streaming services (Pro+, see below) — so `resultsOnMyServices` (and therefore the second row) is naturally Pro+-only with no separate gating. A user with no ratings/watched titles yet gets no seeds, so neither row renders — same "just don't show the empty row" convention as every other home row.
- Row names: **"Suggested for you"** and **"Suggested on your services"**, both on `/`; `/my-services` has its own "Suggested for you" row backed by the same endpoint.
- **Infinite scroll:** both rows paginate via `page` (default 1) in the request body — page `n>1` re-fetches each seed's TMDB `/recommendations` at TMDB page `n` instead of page 1. Since the endpoint is stateless/per-user (no server-side "already sent" state), the Frontend (`useHomeData.js`/`useMyServicesPageData.js`) keeps a running set of every id it has already shown and folds it into `exclude` on every call — that's what stops later pages from repeating earlier ones. A page coming back empty means that seed pool is exhausted, so `hasMore` flips false and the row's `MediaRow` stops asking for more.

### Collections

- `GET /api/content/collection/:id` (`worker/src/routes/content/details.js`) wraps TMDB `/collection/{id}`; `normalize.js` `normalizeCollection()` maps `parts` through the existing `toCard("movie", …)` so a collection's films render as ordinary movie cards. TMDB collections are movie-only (no TV equivalent).
- **`/collections` is search-only** — TMDB has no "list/browse all collections" endpoint, only `/search/collection` (`GET /api/content/search/collections?q=&page=`, `features/collection/hooks/useCollectionSearch.js`, debounced same as the main search box). `CollectionsPage.jsx` shows a prompt until the user types ≥2 characters, then a grid of `components/detail/CollectionCard.jsx` (poster + name only — no follow/watchlist affordances make sense for a collection, so it's a dedicated component rather than reusing the movie/show-specific `MediaCard`).
- Missing `overview` in the requested language is backfilled from `GET /collection/{id}/translations` (matched to the requested language, else en-US) rather than a second `/collection/{id}` fetch in a different language.
- `normalizeMovie()` passes a movie's `belongs_to_collection` straight through as `collection: {id, name, poster_path, backdrop_path}` (or `null`) — free, no extra TMDB call. `MoviePage.jsx` shows a "Part of the X Collection" link when present, to `/collections/:id` (`CollectionPage.jsx` + `features/collection/hooks/useCollectionData.js`).

### Certifications

- `GET /api/content/certifications` (`worker/src/routes/content/reference.js`) wraps TMDB `/certification/{movie,tv}/list` → `{movie:{US:[{certification,meaning,order}],…}, tv:{…}}`, cached at `TTL.certifications` (7d, static reference data).
- Per-title certification comes for free off data already fetched: `tmdb/regional.js` `movieCertification()` / `showCertification()` reads it out of a movie's `release_dates` (already appended) or a show's `content_ratings` (newly appended to the show detail route) for the same `region` used for regional release dates, exposed as `certification`/`certification_region` on movie/show detail.
- `MoviePage.jsx`/`ShowPage.jsx` render it as a "Certification:" label + badge next to Genres (same label convention as "Genres:"), `title=` attribute on the badge showing the `meaning` looked up from the catalog above (`lib/certifications.js` `certificationMeaning()`). Scoped to detail pages only — list/discover/batch cards don't carry `release_dates`/`content_ratings` and adding it there would fatten every browse response for a feature that wasn't asked for there.
- The badge is a `<Link to="/certifications">` — a new footer page (`StaticInfoPages.jsx` `CertificationsInfoPage`, same `InfoPageShell` pattern as About/Help/Terms/Privacy/Contact) explains what a certification is and lets you pick a country (defaulting to your `effectiveWatchRegions[0]`, else US) to see that country's full movie + TV certification tables straight from the `/api/content/certifications` catalog.

### NSFW filtering beyond the `adult` flag

TMDB's `adult` flag misses softcore/erotica titles that are only tagged via keywords. `worker/src/tmdb/nsfw.js` is the single tunable module: `NSFW_KEYWORD_IDS` (a deliberately narrow curated set — porn/softcore/hentai/pink-film/sexploitation-style ids only, **not** generic keywords like "nudity" that hit mainstream titles), `NSFW_TITLE_RE` (a title-only regex fallback), and `NSFW_ALLOW_IDS` (per-type id allowlist for known regex false positives). `isNsfw(raw, type)` = `adult || keyword hit || (not allowlisted && title regex hit)`; `filterNsfw(rows, includeAdult, type)` applies it. Wired in: `/discover/*` (`without_keywords` pipe-joined ids sent to TMDB **and** a Worker-side `filterNsfw` post-filter, since TMDB's own list endpoints ignore it), `/list/:kind`, `/api/search` (`normalizeSearchResults`), `/batch` and detail routes (`nsfw` field on cards/movie/show/person-credits). Frontend detail gates and `usePersonData`/`useActivityFeed` treat `adult || nsfw` as restricted, same as the plain `adult` check before.

### User avatars

Three `profile.avatar_type` values, no Worker involvement — all pure Frontend + Supabase Storage (migration 033):

- **`default`** — the username's first letter on a plain circle, same as the app always showed (an earlier generated-identicon pattern was tried and dropped — not liked, reverted to plain initials).
- **`poster`** — any tier can pick a **movie** poster as their avatar via `components/ui/MediaSearchModal.jsx` (`mediaTypes={["movie"]}`; the same component defaults to movies+shows for `FavouritesEditor.jsx`, which still allows both); stores `avatar_poster_media_type`/`avatar_poster_tmdb_id`/`avatar_poster_path`, rendered via the existing `tmdbImg()`.
- **`upload`** — a custom cropped photo, **Pro/Pro+/God only**. `components/profile/AvatarPicker.jsx` opens a `react-easy-crop` crop-and-zoom modal, `lib/cropImage.js` `getCroppedImageBlob()` renders the crop to a 512×512 canvas → JPEG Blob, uploaded to the public `avatars` Supabase Storage bucket at `${uid}/${Date.now()}.jpg` (a fresh filename per upload so the CDN URL always cache-busts). `useEditProfile.js`'s `setAvatarPoster`/`uploadAvatarPhoto`/`setAvatarDefault` all capture the previous `avatar_upload_path` before writing and delete that old storage object afterward whenever it's being replaced or abandoned — so switching to a poster avatar, uploading a new photo, or resetting to default never leaves an orphaned file in the bucket. Tier is enforced **server-side twice**, never trusting the client: the `guard_profile_avatar_tier` trigger on `profile` (rejects the row update) and the `avatars` bucket's `storage.objects` RLS (rejects the upload itself) both call `get_effective_tier()`. A later downgrade does not retroactively clear an existing upload.
- `components/ui/Avatar.jsx` (takes `username` + the three avatar_* fields, not a user id — the identicon that used it was removed) is the single renderer used everywhere an identity shows: `ProfileMenu` (own nav, fetched eagerly so it's visible on the closed button), `ProfilePage` header, and `UserResultRow` (search/observer lists — `search_profiles`/`get_observers`/`get_observing` RPCs were extended to return the three avatar columns). It is **not** wired into the activity feed or "who rated this" panel — neither shows any identity avatar today (not even initials), and both are backed by SQL RPCs (`get_activity_feed_v2`, `get_observed_ratings_for_entity`) that would need their own migration to add the columns; left as a follow-up.
- `lib/tier.js` `isProTier()`/`isPremiumTier()` is a new shared helper for tier-gated UI — introduced here since avatar upload needed one; the four pre-existing ad hoc tier-check duplicates (`ProfileStats.jsx`, `useProfileStats.js` and the old share card files, since removed) were left as-is (unrelated to this feature).

---

## CI/CD & Deployment

| Target | Mechanism | Trigger |
|---|---|---|
| Frontend (`watchpapa` Pages) | Cloudflare Pages git build — `cd Frontend && npm run build`, publish `Frontend/dist` | push to `production` |
| Worker (`watchpapa-api`) | Cloudflare Workers Builds — root `worker/`, `npx wrangler deploy` | push to `production` |
| Worker CI | `.github/workflows/ci.yml` — job `test`: `npm ci`, `npm test` in 4 timezones, plus `format:check`, `lint`, `dup`; job `database`: `npm run test:db` against a throwaway Postgres 17 in Docker | every push / pull request touching `worker/` or `Backend/src/db/migrations/` |
| Worker (backup) | `.github/workflows/deploy-worker.yml` — `npm ci && npm test && wrangler deploy` | `workflow_dispatch` only |
| DB backup | `.github/workflows/db-backup.yml` → `scripts/db-backup.sh` (pg_dump client 17 via the **session pooler**, gzip, `age`-encrypt) → private R2 bucket `watchpapa-db-backups` (30-day lifecycle rule) | daily 03:17 UTC + `workflow_dispatch`; a failed run emails the repo owner |

**Pages production env vars** (dashboard): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, **`VITE_API_BASE_URL=https://api.watchpapa.tv`** (the frontend calls the Worker cross-origin directly — the `_redirects` `/api/*` proxy does not forward).

**Worker secret** (`wrangler secret put`): `TMDB_API_KEY_SECRET`. **Worker binding**: `HYPERDRIVE` id `1b02c04c106949288724ad2a003ee046` (→ Supabase session pooler, caching disabled).

**deploy-worker.yml GitHub secrets** (if used): `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.

**db-backup.yml GitHub secrets:** `SUPABASE_DB_POOLER_URL` (session pooler string — the direct host is IPv6-only, GitHub runners have no IPv6), `AGE_PUBLIC_KEY` (the matching **private key is kept offline** — without it backups are unreadable), `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`.

**What a backup contains / restore:** data-only `auth.users`, `auth.identities`, `auth.audit_log_entries`, `storage.buckets`, `storage.objects` + `CREATE EXTENSION` for every extension installed in `public` (`pg_trgm`, `unaccent` — `pg_dump --schema` skips extensions, which silently dropped 35 functions and 6 trigram indexes on the first real restore) + the **full `public` schema** (DDL, data, RLS policies, functions, triggers, GRANT/REVOKE — privileges are deliberately kept). Not included: sessions/refresh tokens (users sign in again), `auth`/`storage` migration bookkeeping, the trigger on `auth.users` (re-apply `Backend/src/db/migrations/026_handle_new_user_trigger.sql`), and the avatar **files** themselves (only their metadata). Restore into a fresh Supabase project: `age -d -i key.txt watchpapa-YYYY-MM-DD.sql.gz.age | gunzip | psql "<url>" -v ON_ERROR_STOP=1`. The pipeline + that exact restore is exercised by `npm run test:backup` (plain Postgres 17 modelled as a fresh Supabase project). **Real-project drill (2026-10-12):** a CI-produced backup restored into a scratch Supabase project gave identical row counts for all 40 tables, identical policy/trigger/constraint/RLS/grant fingerprints; the only errors were `permission denied to change default privileges` for `supabase_admin`'s default ACLs (expected — a fresh project already has them, ignore with `ON_ERROR_STOP=0`). The drill also exposed the missing-extensions gap above (fixed; re-verify on the next backup). Run the restore with a `psql` >= the dump's pg_dump version (dumps contain `\restrict` lines).

**Production:** Frontend `https://watchpapa.tv` (Pages). API `https://api.watchpapa.tv` (Worker route on the still-proxied A record; also `watchpapa-api.dursky-k.workers.dev`). No origin server — the droplet is decommissioned.

---

## Common Workflow Patterns

**New app feature page:**
1. Page component → `Frontend/src/pages/app/`; domain hook → `Frontend/src/features/<domain>/hooks/`
2. Register route in `App.jsx`
3. Content data → the content hooks in `features/content/hooks/` (never a content table)
4. User data → `supabase` client in the hook (RLS-gated), keyed by `tmdb_id`
5. Worker data → `apiFetch(path, { session })` from `Frontend/src/lib/api.js`

**New admin feature:**
1. Worker route → `worker/src/routes/admin/<name>.js` (Hono sub-app), mount in `admin/index.js`
2. Frontend hook → `Frontend/src/features/admin/hooks/` using `adminFetch(path, options)`
3. Page → `Frontend/src/pages/admin/`, register as nested child of `/admin` in `App.jsx`

**New content endpoint (Worker):**
1. Route → the matching file in `worker/src/routes/content/` (or a new one mounted in `routes/content.js` or `index.js`); rules go in `worker/src/content/`
2. TMDB call via `tmdbFetch(env, path, params, { ttl })`; shape the response in `worker/src/tmdb/` (`normalize.js` for detail pages, `cards.js` for lists)
3. Watch the Free-plan subrequest budget; add a cap `var` if it can fan out

**Worker user-data endpoint:**
1. Route file → `worker/src/routes/`, mount in `index.js`
2. `return withSql(c, async (sql) => { const rows = await sql\`SELECT ...\`; ... })` — raw tagged-template SQL, `sql.begin()` for transactions
3. `requireAuth` / `requireAdmin` / `mutationRateLimit` / `auditLog(...)` middleware as needed

**Schema change (new migration):**
1. Create the next-numbered file in `Backend/src/db/migrations/` (currently `050_<name>.sql`)
2. Apply via `mcp__claude_ai_Supabase__apply_migration`
3. Update the Migration History table in this file

---

## External Integrations

| Service | Role | Config |
|---|---|---|
| TMDB API v3 | Live content source | `TMDB_API_KEY_SECRET` (Worker secret); all calls via `worker/src/tmdb/client.js` |
| Supabase Auth | Email/OTP + OAuth, JWT issuance | Worker verifies JWTs locally via JWKS (`${SUPABASE_URL}/auth/v1/.well-known/jwks.json`, ES256); `VITE_SUPABASE_*` (frontend) |
| Supabase PostgreSQL | Primary database | Worker: `HYPERDRIVE` binding. RLS tests: `DATABASE_URL` (session pooler, SSL) |
| Cloudflare Pages | Frontend hosting (`watchpapa`) | Build `cd Frontend && npm run build`; publish `Frontend/dist` |
| Cloudflare Workers | API (`watchpapa-api`) | Route `api.watchpapa.tv/*`; Hyperdrive; rate-limit bindings |
| Resend SMTP | Transactional email | Configured in Supabase Auth SMTP settings |

---

## Visual Design (frontend)

Black and white, editorial. **[design.md](design.md) is the source of truth** (colour, type, layout
rules); the tokens are in `Frontend/src/styles/globals.css`, whose first lines are the Hallmark
stamp (the design linter reads its waivers there). Font: Schibsted Grotesk, self-hosted. Done on
branch `redesign/hallmark` (2026-12-08): navigation, home, title (movie, show, season, episode),
person, Movies, Shows, People, Top 100, search, collections, My Services, watchlists, follows, Releases Radar,
profile, ratings and activity pages, sign-in and sign-up, settings, edit profile, the activity feed,
admin and footer pages, notifications, observe lists and requests, Find people, import, adult and 404:
every page is recomposed. The dated sections below describe structure and behaviour;
where they mention a colour or effect, `design.md` wins.

- **Home** (`AppHomePage`): `ContentHero` is a fixed-height still with title and actions on it and a
  poster strip that swaps the title; on `lg+` `ComingSoonList` sits beside it at the same height,
  soonest first, scrolling inside (the Coming soon row is hidden there). `HeroBanner` is a static
  block shown while loading. Cards follow through `QuickFollow`. The home lead's description line
  needs `overview` on Worker cards (`worker/src/tmdb/cards.js`).
- **Title pages**: `DetailPageLayout` takes `title, subtitle, meta[], backdropPath, poster, actions,
  panel, aside, after, children`. `Story` (tagline + synopsis), `FactList` (details), `EpisodeList` (ruled episode rows, season and
  episode pages; scrolls inside its section through `ui/ScrollBox`, as do the show page's seasons and
  Coming soon), `PrevNext`, dates through `lib/dates.js`, `CastGrid`
  (first 12), `CrewSection` (first two departments).
- **Browse and lists**: `ui/JumpIndex` (section index under a page title: genres, My Services rows).
  Movies and Shows give every genre a row, but `home/GenreRow` fetches it only when the reader gets
  near. `home/PosterThumb` is the small poster of list rows and follows the "Blur NSFW posters"
  setting. `people/Portrait` and `people/PersonRows` serve the People chart and search.
- **Watchlists, follows, calendar**: titles are ruled rows. `ui/PageHeader` takes `ruled` for the
  title rule. The calendar is split into `components/calendar/` (`MonthGrid`, `DayRows`,
  `CalendarEntry`, `FollowedList`) with its date arithmetic in `lib/calendarDays.js`; the plan limits
  for follows live in `lib/followLimits.js`. `useSearchParamState` builds on the address bar, not on
  React Router's `prev`, so two writes in one click both stick (this had made only the first
  watchlist openable).
- **Profile**: `ProfileActivity` shows the newest ratings and, on your own profile only, watches
  (`watch_log` is readable by its owner only), through `useProfileActivity`; a rating and a watch of
  one title on one day are one entry. `ProfileStats` adds the watch figures (the month chart is Pro,
  like the rating one). The rules are in `lib/watchActivity.js`, tested by `npm test` in `Frontend/`.
- **Activity page** (`/u/:username/activity`): reads every rating and watch, shows 100 entries at a
  time grouped by day (`groupByDay`). Streaks of two days or more (`streakRuns`, computed in the
  browser from the same watch dates the Worker's streak uses) are a line beside the days; own profile
  only, like the watch diary.
- **Activity feed** (`/feed`): ratings grouped by day. `ui/DayRow` is the day row it shares with the
  activity page.
- **Footer pages**: `static/InfoPageShell` gives each direct `h2` child an anchor and, from three
  sections up, lists them beside the text with `ui/SectionNav` (also used by Settings). The anchors
  come from `lib/infoSections.js`, tested by `npm test` in `Frontend/`.
  `SectionNav` marks the section being read on every scroll (rule in `lib/currentSection.js`, tested
  the same way) and, when the list is taller than the window, scrolls itself to keep the mark in sight.
- **People**: `observe/UserResultRow` exports `UserList` (Find people, observer lists). Find people
  shows the people you observe until you type.
- **Share cards**: drawn with `lib/shareCanvas.js`, handed over by `lib/shareImage.js`.

### UI foundations (2026-09 redesign)

- **Tokens.** `styles/globals.css` declares the palette as Tailwind v4 `@theme` colors
  (`bg`, `surface`/`surface-2/3/4`, `border`/`border-strong`/`border-hover`, `brand`/`brand-deep`/
  `brand-light`, `accent`, `text`/`text-muted`/`text-dim`/`text-faint`/`text-link`/`heading`), so new
  code writes `bg-surface border-border text-text-muted`. Older files keep the identical hex
  literals — no mass rewrite. Also defined there: every keyframe the app references (the old
  `index.css`/`App.css` were never imported and are deleted), `prefers-reduced-motion`,
  `@utility pb-safe/pt-safe/px-safe/pb-tabbar/scrollbar-none`, breakpoints `xs` (400px) and
  `3xl` (1920px), and variants `landscape-short:` (rotated phones, `max-height:500px`) and
  `touch:` (`hover:none`). `index.html` sets `viewport-fit=cover` so safe-area insets are real.
- **Breakpoint convention.** `<md` phone (bottom tab bar + drawer), `md–lg` tablet (text nav),
  `lg+` desktop (detail/admin/settings sidebars), `xl+` wide, `3xl` ultrawide (1920px page cap).
- **Hooks** (`src/hooks/`): `useClickOutside(refs, fn, active)`, `useEscapeKey(fn, active)`,
  `useMediaQuery(q)` + `useIsPhone/useIsDesktop/useIsLandscapeShort/useIsTouch`,
  `useBodyScrollLock(active)` (ref-counted, scrollbar-compensated).
- **Primitives** (`components/ui/`): `Button` (variant primary/secondary/outline/ghost/danger/
  success, size xs–lg, `loading`, `icon`, `to`/`href`), `IconButton` (label required, `badge`),
  `Switch` (44×24, replaces the 176px `Toggle` in dense rows), `Badge`, `PillTabs` (scrollable
  tablist of underlined text tabs), `Select` (native, `size`/`full`), `PageContainer` (`narrow|reading|standard|wide|full`),
  `PageHeader` (h1 + actions + toolbar slot), `SectionTitle`, `EmptyState`,
  `ErrorNote`, `Skeleton` (+ `SkeletonPoster/Grid/Row/Lines`), `LoadMoreButton`, `Popover`
  (portaled, viewport-clamped, flips), `Sheet` (bottom sheet; side panel on `left`/`right` and
  automatically on rotated phones), `Modal` (full-screen `<sm`), `Menu`/`MenuGroup`/`MenuItem`/
  `MenuDivider` (ARIA menu with arrow-key nav), `DataTable` (table `md+`, stacked cards `<md`).
  `lib/cn.js` now uses `tailwind-merge` so caller classes override primitive defaults.
- **Icons.** `components/icons/index.jsx` — one Feather-style set (`size` prop). New code imports
  from here instead of pasting inline SVGs.

### Detail pages (2026-09 redesign, phase 3)

- `components/detail/DetailPageLayout.jsx`: `DetailHero.jsx` renders the unblurred full-width still, then poster, title, facts and actions (Follow). **The panel is mounted once** — an earlier version rendered it in both a hidden sidebar and the content column, and the two `useRating`/`useItemWatchlistStatus` instances drifted apart. Below `lg` the `<aside>` is a full-width block holding the activity panel. A slim fixed title bar appears under the header on phones once the hero scrolls away.
- `components/detail/MediaActionPanel.jsx` ("Your activity") replaces the stack of seven self-margined widgets: `RatingSidebar` (hearts 30px on 40px hit areas; rated → "Change"/"Clear" buttons), then a `grid-cols-3` row of `ActionChip`s — `WatchedPanel` (see "Watch diary" below), `AddToWatchlistButton variant="chip"` (picker is a `Popover`/`Sheet` too — the old absolutely-positioned `min-w-max` toast is gone), Share — then `RatingHistogram`, then `RatingHistoryPanel` + `ObservedRatingsPanel` as consistent collapsible rows. Movie/Show pass `watched` + `watchlist` + `onShare`; Season/Episode pass `rating` + `watched`; people have no panel.
- `FollowButton` shows "✓ Following ✕" on every device (no hover-only label swap); cards use the square `QuickFollow`. `CastGrid` shows 2:3 portraits in 3/4/6 columns. `WhereToWatch` region tabs and `PersonPage` filmography filters use `PillTabs`.

### Responsive sweep (2026-09 redesign, phase 7)

- Every remaining page now uses `PageContainer` + `PageHeader` + shared `EmptyState`/`ErrorNote`/`Skeleton`/`LoadMoreButton`: Watchlists (`PillTabs` list tabs, `PosterGrid`, `Modal` delete confirm), Follows (`PillTabs` with counts, 2-col grid at `lg`), Collections/Collection (`PosterGrid`; the collection page uses `DetailPageLayout`), My Services (tier from `useCurrentUser`, `EmptyState` gates), Home (`SkeletonPosterRow`), Notifications / Activity / Observe lists & requests / Find People, Updates (editor role from `useCurrentUser`).
- `SubscriptionPage`: the two 5-column tables render as one card per plan below `md` and as cards per reward situation below `sm`. `Footer` links are a 2/4-column grid on phones with `pb-safe`; `Breadcrumbs` match the main padding and scroll instead of wrapping; `EarlyAdopterBanner` is a one-line strip on phones; `AuthPromptModal` and `MediaSearchModal` are `Modal`s (full-screen on phones). Calendar `max-h` uses `svh`.

### Admin (2026-09 redesign, phase 6)

- `pages/admin/AdminPage.jsx`: grouped text list from `lg`, scrolling tabs below; breadcrumbs name the current page. Every admin page uses `PageHeader size="sm"`, `Button`, `Badge`, `ErrorNote`, `Skeleton`, and `components/admin/StatCard.jsx` (`StatCard` + `StatGrid`). Every `<table min-w-…>` is now a `DataTable` (real table `md+`, stacked cards `<md` with `cardActions`): Early Adopters, Referrals, Reward Codes, Audit Log. Reward-code edit/delete/claims and the audit detail are `Modal`s; User Lookup cards link to `/admin/audit-log?user_id=…` (the Worker filter for it lands in phase 8).

### Settings, profile, edit profile (2026-09 redesign, phase 5)

- `pages/app/SettingsPage.jsx` is now a thin composer: `features/settings/hooks/useSettingsData.js` (profile row, blocked list, expiry — tier/EA from `useCurrentUser`) + one component per section in `features/settings/sections/` (`Profile`, `Preferences`, `ContentRegion`, `Streaming`, `HomeRows`, `Privacy`, `Plan`, `Data`, `Account`), each owning its own state and writes exactly as the old 1015-line file did. Shell pieces in `components/settings/`: `SettingsSection` (anchored card, `danger` variant), `SettingsRow` (label + hint left, control right; stacks below `sm`; `stack` for wide controls), the section index is `ui/SectionNav` (sticky side rail at `lg+`, scrolling tabs below, IntersectionObserver highlight). `Switch` replaced the 176px `Toggle` everywhere (`Toggle.jsx` deleted); provider tiles are 3/4/5/6 columns with 40px logos; delete-account confirm + done are `Modal`s.
- **Profile banner** (migration 043): `components/profile/ProfileBanner.jsx` renders a 3:1 band of the chosen favourite's **backdrop** (poster fallback — `useProfileData`/`useEditProfile` now put `backdrop_path` on favourite media) at the saved % crop via `lib/profileBanner.js` (`bannerSource`, `cropStyle` — background-size/position maths, no pixel export or upload). `components/profile/BannerPicker.jsx` on `/profile/edit` picks Auto / favourite 1–5 and opens a `react-easy-crop` `Modal` (aspect 3) whose `croppedArea` percentages are saved by `useEditProfile.saveBanner({position, crop})`.
- `ProfilePage`: banner (see above) with the `xl`/`2xl` avatar overlapping it — the content block is `relative z-10` because the positioned banner would otherwise paint over it — name + tier/private badges, member-since, actions as `Button`s, counts row (Observers / Observing / Ratings). Recent ratings grid 3/4/5/6/8 columns; favourites always 5 across. `Avatar` gained `xl` (96px) and `2xl` (128px). `EditProfilePage` uses `SettingsSection` cards; `AvatarPicker` shows a 128px preview with three option cards (Initials / Poster / Photo·Pro) and a `Modal`-based crop step; tier comes from `useCurrentUser`.

### Browse, people, search, adult (2026-09 redesign, phase 4)

- **Skeleton rule**: a loading placeholder must mirror the real layout (same grid/columns, row heights, container padding, card slot widths). `SkeletonPoster` matches `MediaCard` (gap + two-line title block), `SkeletonPosterRow` matches `MediaRow` (lg section title, edge bleed, `ROW_SLOT_CLASS` widths incl. `xs`/`3xl`), `SkeletonPosterGrid` matches `POSTER_GRID_CLASS`, `SkeletonRatingCard` matches `ProfileRatingCard`. List pages (Follows, Activity: 2-col at `lg`; Notifications, Find People, Observe lists/requests: single column) use row-height skeletons; Profile, Settings, Edit profile, Updates and admin Overview skeletons reflect their real section structure; the calendar month skeleton follows the month's real `days` (incl. blank padding cells).
- `pages/app/MediaBrowsePage.jsx` is `/movies` and `/shows` (`kind="movie"|"show"`, calls `useMediaBrowse` directly — the two near-identical page files are 5-line wrappers and the per-kind hook wrappers were deleted). Title with a genre index (buttons that jump to the genre rows; `SearchBar` below `xl`), then the home page's `ContentHero` + `ComingSoonList` fed with this kind only (cards set `hideType`), Popular, services and genre rows. `SkeletonPosterRow`, `ErrorNote`.
- `components/home/PosterGrid.jsx` (`POSTER_GRID_CLASS`) is the one poster grid (2 cols at 320, 3 from `xs`, auto-fill 130→150→168→190px). `MediaCard` is fluid (`w-full`); `MediaRow` gives each slot an explicit width (`ROW_SLOT_CLASS`), scroll-snaps on touch with full-bleed edges, and shows hover chevrons only from `lg`. `MediaGrid` = `SectionTitle` + `PosterGrid` + `LoadMoreButton`.
- `PeoplePage` is a ranked chart: four large portraits, then numbered ruled rows in 1/2/4 columns; `SearchPage` uses `PillTabs` (type + counts) and a `Select` sort that stacks under the tabs on phones, `PosterGrid` for media (kind and year under each), `PersonRows` for people, `PopularRows` before a query, `EmptyState`s and `LoadMoreButton`; the header hides its own search field on `/search`. Collections come from a second request (`useCollectionSearch`, since TMDB's multi-search leaves them out): their own tab, the first few above the posters under "All", and two suggestions in `SearchBar`'s dropdown; a collection named exactly like the query is ranked first; `AdultPage` has the same toolbar and a `Button`-based interstitial.

### Header, account menu, mobile navigation (2026-09 redesign, phase 1)

- **`features/profile/CurrentUserContext.jsx`** — `CurrentUserProvider` (mounted in `App.jsx`
  inside `PreferencesProvider`, seeded with the profile row App already fetches — `role`,
  `avatar_*`, `referral_code`, `is_private` were added to that select) exposes
  `useCurrentUser()` → `{ username, role, isAdmin, isEditor, tier, isEarlyAdopter, avatar,
  referralUrl, unreadNotifications, setUnreadNotifications, pendingRequests, refresh,
  refreshCounts, loading }`. Tier/EA fetched once; badge counts refresh on every route change.
  `AdminRoute` and `useIsAdmin` read it instead of running their own `profile.role` query.
  Profile writers (avatar/username in `useEditProfile.js`, `SettingsPage.jsx`) call
  `notifyProfileUpdated()` from `features/profile/profileEvents.js` so the header updates live.
- **Information architecture** lives in `components/layout/navigation.js` and is rendered by every
  surface: Browse (Popular · Movies · Shows · People · My Services · More ▾ = Top 100, Collections, Adult
  when both adult switches are on), Library (Watchlists, Follows, Releases Radar, Import), Social
  (Activity, Find People, Observe Requests [pending badge], Notifications [unread badge]), Account
  (Edit profile, Settings, Plan & rewards), Admin panel (role 4), Sign out.
- **Header** (`Navbar.jsx`): `<md` → ☰ (opens `MobileDrawer`), logo, search icon, bell, avatar
  (signed out: Sign in). `md+` → text nav + More, Radar icon, Register. `xl+` → inline dense
  `SearchBar` (280px, 300px at `2xl`); below `xl` a search icon opens a panel. Rotated phones (`landscape-short:`) shrink it to 48px.
- **Account menu** (`AccountMenu.jsx`): click-to-open on every device (the old hover-open /
  click-navigates split is gone). Identity card (links to `/u/:username`) → one "Invite friends"
  row (copy + share) → Library / Social / Account groups → Admin → Sign out. Renders as a
  `Popover` on `md+` and a bottom `Sheet` on phones (the same `AccountMenuContent` is what the
  tab bar's "You" tab opens).
- **`BottomTabBar.jsx`** (`<md`, hidden on rotated phones, `pb-safe`): Home, Browse (opens the
  drawer), middle slot, Radar (sign-in prompt when signed out), You (account sheet / Sign in).
  `AppLayout` owns the drawer/account-sheet/auth-prompt state and pads the page bottom with
  `pb-tabbar`; `ReportBugButton` sits above the bar and is icon-only `<sm`.
- **Middle slot preference** (migration 046, `setting_bottom_tab_middle`): Search for everyone by
  default, except Pro+ accounts default to My Services (the tier that can actually use it) — a
  `Settings → Preferences` row lets Pro+ switch back to Search; below Pro the slot is always Search
  with no toggle shown.

---

## Key Conventions

- **No content in the DB.** Movies/shows/etc. are always fetched live from TMDB via the Worker (`features/content/hooks/*` on the frontend, `tmdbFetch` in the Worker). The 15 mirror tables are empty and unused.
- **Content is keyed by `tmdb_id`.** User rows (`user_rating`, `watchlist_item`, `profile_favourite`, `user_followed_*`) store `(media_type, tmdb_id)` — no FK to any table. Hydrate cards via `useContentBatch`.
- **Raw SQL only (Worker).** `worker/src/db.js` `withSql(c, sql => …)` with `postgres.js` tagged templates + `sql.begin()` for transactions. int8 is parsed as a JS number.
- **PK types.** `profile.id` is UUID = `auth.users.id`. Other user tables use `bigint` identity PKs.
- **Frontend data split.** `supabase` client for user tables (RLS-gated). `apiFetch()` (`lib/api.js`) → Worker for content, search, import, rewards, referral, announcements, admin.
- **Admin fetches.** `adminFetch()` at `Frontend/src/features/admin/adminFetch.js` — auto-attaches the Bearer token.
- **Free-plan awareness (Worker).** 50 subrequests + 10 ms CPU per request. Cache API calls share that budget → use `fetch(url, { cf: { cacheEverything, cacheTtl } })`, not `caches.default`. Fan-out endpoints cap by a wrangler `var`.
- **Worker code quality.** New modules follow the developer guide ([Documentation/contributing.md](Documentation/contributing.md)): pure functions with the clock passed in, `RangeError` for invalid input, camelCase names (ALL_CAPS only for fixed module-level constants), Conventional Commits enforced by the commit hook. Prettier/ESLint/jscpd cover the whole Worker, so run `cd worker && npm run format:check && npm run lint && npm run dup` before pushing.
- **Migrations are one-way.** Never modify an applied migration file. Create a new numbered file.
- **Standing rules for AI sessions** are in [.claude/CLAUDE.md](.claude/CLAUDE.md) (2026-12-08): clean code, testing, security, and which document to update with which change. Security concerns are written into [Documentation/security/security.md](Documentation/security/security.md) as soon as they are found.
- **Content locale travels as query params, never headers/JWT.** `/api/content*` and `/api/search*` are anonymous, edge-cached routes — a locale read from a JWT/DB would poison a shared cache or force it private. `lang`/`region`/`native` (see API Route Map) are the only channel; `worker/src/tmdb/client.js` `buildUrl` relies on their fixed position in the query string to keep the edge cache key stable.
- **Adult filtering = `adult || nsfw`, not just `adult`.** TMDB's `adult` flag misses keyword-only softcore/erotica content; every gate (`useMovieData`, `useShowData`, `usePersonData`, `useActivityFeed`, and the Worker's `/discover`, `/list`, `/search`) checks `nsfw` alongside `adult`. Tune the keyword/regex/allowlist in the one file, `worker/src/tmdb/nsfw.js`.
- **Watch-provider data requires JustWatch attribution.** Any UI showing TMDB watch-provider data (Settings, `WhereToWatch`) must credit JustWatch per TMDB's terms — see `lib/constants.js` `JUSTWATCH_ATTRIBUTION_URL`.
- **New follows are blocked once a movie is released or a show has ended** (`lib/followGate.js` `movieFollowBlock`/`showFollowBlock`) — client-side only, since the DB can't know TMDB release dates. Existing follows are never affected: nothing in the calendar/follows read path filters by release/end state, so an already-followed released title keeps showing everywhere. Relies on the Worker card actually carrying `status` for shows — see "Show status backfill" above; without it every show on a browse row looks un-ended regardless of its real state.

---

## Recent Fixes & Features

### Black screen after a deploy (2026-12-08)

- Only Home is in the main bundle; every other page is a lazy chunk. A tab opened before a deploy asked for chunk
  names that were gone, got `index.html` back and drew nothing. `lib/missingChunk.js` now reloads once on
  `vite:preloadError`, and `components/RouteError.jsx` shows "This page did not load" instead of a blank screen.
- A new app route must also be listed in `Frontend/functions/_middleware.js`, or it answers 404.
  `worker/test/pagesMiddleware.test.js` checks this: run the Worker tests after adding a route.

### Continue watching (2026-12-08)

- `Frontend/src/lib/continueWatching.js` holds the rules: shows from the diary, most recently watched first; the
  next episode is the first one out after the furthest seen (an earlier gap is not offered); "left" counts from
  there; new for a week after it airs. `watchProgress.js` gained `highestSeen`.
- `features/home/hooks/useContinueWatching.js` reads the diary and `stopped_show`, then a show page and a season
  list per show (the API's existing endpoints), ten shows at a time until ten have something left, at most 20.
  `components/home/ContinueWatching.jsx` draws it as a sideways strip (`components/ui/ScrollStrip.jsx`, shared
  with the poster rows); it is the home row `continueWatching`, first by default and also for orders saved before it existed.
- **Stopped watching** writes `stopped_show` (migration 054). The notification job leaves that show out for that
  person, and logging a watch of it removes the row.
- **New episodes** (v3.3): `newEpisodes` in `watchProgress.js` counts the unseen episodes of a viewer who was
  once up to date. The Watched button of a show or season then reads "Watched, N new episodes".
- **List pages** (Library menu): `/continue-watching` lists every show part way through and `/new-episodes` those
  with new episodes. Both are `components/home/ShowListPage.jsx` over the home row's hook and card, looking at up
  to 150 shows; each card also has "Watched up to…", which opens `CatchUpModal` at the next episode.

### Title notifications (2026-12-08, live)

- **Job:** `worker/src/notify/`, on its own cron trigger (`NOTIFY_CRON`, every two minutes, four titles
  a run) so it does not share the import job's 50-request limit. `tick.js` takes the titles due today
  (followed, listed, or a show with something watched or rated); `check.js` reads each from TMDB once
  and writes every viewer's notices with the morning they should appear (`morning.js`, 08:00 local),
  so no episode list or release date is stored. `episodes.js`, `movies.js` and `offers.js` hold the
  rules; `repo.js` the SQL.
- **Rules:** more than two episodes behind, or a listed show not started: season starts only. A
  followed show not started: every episode. Arrivals only when it gets better on the viewer's own
  services (nothing, then rent or buy, then no extra cost); a country looked at for the first time is
  recorded silently. Nothing about what was watched; a release and an arrival become one notice.
- **Shared with the frontend:** the Worker imports `Frontend/src/lib/watchProgress.js`.
- **Bell:** `components/notifications/NotificationList.jsx` (bell and page), words in
  `Frontend/src/lib/notificationFeed.js`; titles and service names are looked up when shown
  (`useNotificationWords`). Settings → Notifications has the switches and muted titles.

### Clean-up of older Worker code, second batch (2026-12-08)

- The import path, rewards, announcements, the admin routes, the content, search, image, sitemap and meta routes and the TMDB shaping code are split into small modules, with tests first. Every Worker file is inside the linters.
- Six bugs found on the way, each fixed with a failing test first:
  - one import job the database refused was retried for ever and stopped everyone's imports;
  - an import rating date that does not exist is refused;
  - a limited reward code could be redeemed more often than allowed by claims arriving together;
  - the admin's bulk enable, disable and delete of reward codes never worked on the Worker (array bind);
  - ids from a request body reached the TMDB address unchecked (`POST /api/content/batch`, `/recommendations`);
  - `/api/meta` answered 200 for a path named like an object property.
- One change of behaviour: `POST /batch` and one day's entries in `POST /releases` come in the order asked for, not in the order TMDB answered.
- Not done yet: the frontend (which has no test runner).

### Clean-up of older Worker code, first batch (2026-12-08)

- Covered by tests and the linters now: `auth.js`, `db.js`, `env.js`, `ratelimit.js`, `audit.js`, `auditActions.js`, `alerts.js`, `monitors.js`, `trafficGuard.js`, `tmdb/{client,locale,lists,nsfw,recommend}.js`, `import/{resolve,filmKey}.js`, `lib/{csv,letterboxdUri}.js`.
- New small modules: `httpStatus.js` (shared status codes), `tmdb/language.js` (`DEFAULT_LANGUAGE`), `tmdb/idList.js`. `auth.js` exports `ROLE`; `requireAdmin` and `requireEditor` are one `requireRole`. `env.js` exports `positiveInt`.
- The audit middleware now builds its row with `buildAuditEntry` / `pickBodyFields` (before, the tests covered those two while the middleware used its own copy).
- Two fixes: alert messages can no longer ping Discord (`allowed_mentions`), and the TMDB key is redacted before an error body is shortened.

**2026-12-04 profile page redesign with Hallmark (live since v3.0):**
- Full-depth redesign of `pages/app/ProfilePage.jsx` and the profile components, keeping the app's brand (indigo/violet tokens) and adding a fire accent used only for the streak (`--color-fire-core`, `--color-fire`, `--color-fire-deep` and `--animate-flame-flicker` in `styles/globals.css`, which also carries the Hallmark stamp and one waiver). The scaffold's `base.css`/`tokens.css` were NOT imported (global resets would change every page).
- **Streak flame:** `components/profile/StreakFlame.jsx` (drawn SVG, no emoji, flickers only under `motion-safe`) and `StreakStat.jsx`; the size comes from `lib/streakFlame.js` (cold ember at 0 days, then spark from 1, lit from 3, burning from 7, blazing from 30). The header now ends in a strip: counts on the left, the streak on the right (full-width band on mobile). The E2E hooks are unchanged: `data-testid="streak-current"` (the number only), `streak-longest`, the text "Day streak"; "Best N" replaces "(best N)".
- Other changes: stats area re-composed (`ProfileStats.jsx`: one `StatPanel` recipe, three panels side by side on wide screens, sentence-case titles, colours from tokens instead of hex), `ProfileRatingCard`/`ProfileFavourites` on tokens with focus rings and no hover zoom, `ProfileBanner` fallback is a flat tone instead of the purple gradient, "✓ Observing" and "See all →" use icons, new `ProfileSection.jsx` heading (the shared `SectionTitle` is untouched). Dead `fakeHistogram`/`fakeHist` removed.
- Checked: Frontend build, ESLint on the touched files, the full E2E suite (12 tests, no test edited), `sloplint --scope app` (0 FAIL, 0 open REFLEX; open WARN: lazy first image, `::selection` app-wide). Rendered with a faked backend for 0, 2, 5, 12 and 45 days, free-tier locked panels and a 390 px phone.

**2026-12-04 `feat/time-insights` merged into `production` and deployed (fast-forward, 134 commits; migration 049 applied first):**
- **Order that was followed:** merge `origin/production` into the branch (only `CONTEXT.md` conflicted: kept both sides), tests + lint + format + DB tests green, branch pushed and CI green, then migration 049 applied to the live database (checked with a read-only query: `timezone` column, 3 functions, 2 triggers, 36 of 36 profiles on `Europe/Berlin`, `watch_log.watched_at` default gone, 880 rows unchanged), then `production` fast-forwarded and pushed. The Worker deploy was confirmed by probing `GET /api/insights/streaks/:id` without a login: 404 (old Worker) for about 2 minutes, then 401 (new Worker); `/health` and the site answered 200. 049 had to come first: the streak endpoint selects `profile.timezone`.
- **Fixed on the way:** commit `773229c` on `production` had committed `worker/node_modules` as a symlink to an absolute path on one machine (the ignore pattern `node_modules/` only matches directories, not symlinks). It is removed from the index and `worker/.gitignore` now says `node_modules`.
- The `no-claude-coauthor` commitlint house rule was removed from `worker/commitlint.config.js` (it was only meant for the course period). Worker unit tests: 403 (the 391 of the branch plus the monitors and traffic guard tests from `production`), database tests 53.
- Rollback if needed: roll the Worker back first (it reads `profile.timezone`), then run `Backend/src/db/migrations/049_profile_timezone_down.sql`; that drops the column and the timezones users set since.

**2026-12-01 fixes from a code review of the streak and calendar code (branch `feat/time-insights`, merged into `production` on 2026-12-04):**

- **The date core supports the years 1900 to 9999.** `isValidDateStr` rejects earlier years (`MIN_YEAR` in `time/dates.js`), because JavaScript reads the years 0 to 99 as 1900 to 1999 and `addDays("0050-01-01", 1)` used to return `"1950-01-02"`. `addDays`, `daysBetween` and `computeStreaks` inherit the check. `addDays` does not range-check its *result* (`addDays("1900-01-01", -1)` is `"1899-12-31"`).
- **A stored date the core cannot read no longer breaks the streak endpoint.** `watch_log.watched_at` has no `CHECK`, so a row such as `0050-01-01` or a year after 9999 would have made `computeStreaks` throw and the endpoint answer 500. `getStreaks` in `insights/service.js` now leaves such a row out before calling `computeStreaks`.
- `calendar/ics.js` (still no caller): an event `uid` with CR or LF throws a `RangeError` (it was written as it is and could add a line to the calendar), and `serializeCalendar` checks `now` also when there are no events (`assertValidNow`). `LINE_END` names the line ending of the output.
- `worker/test/e2e/helpers/environment.js` stops the Vite server when the start fails, so a broken browser path no longer keeps the port.
- Comments only: the reasons for `MAX_LINE_OCTETS - 1`, `"en-CA"`, the default `.sort()` in `streaks.js`, the `eslint-disable` in `useProfileStreak.js` and the precondition on the ids in `getStreaksForViewer`.
- **Self-review fixes, same day:** `dates.js` has `utcTimeOf` (one place for "date string to UTC time") and `partOf`; `routes/referral.js` lost an unreachable `?? ""`; the database tests share `test/db/helpers/fixtures.js` (`insertUser`) and `openConnection` in `helpers/database.js`. No test or behaviour changed. Known and left: migration 049 rejects a future `watched_at` on `INSERT` only, not on `UPDATE`.
- Each behaviour change has tests that were red first. Unit tests are committed with their fix (the pre-commit hook blocks a red commit). `Documentation/clean-code-principles.md` has the line numbers and the "falls short" lines updated.

**2026-12-01 documentation replaced with the technical writing set (branch `feat/time-insights`, merged into `production` on 2026-12-04):**

- The prepared docs from the technical writing module (the separate repo `CODE-techwriting`) were brought in. `README.md` was replaced (overview, one architecture diagram, getting started, documentation table, roadmap, contributing, licence). Added under `Documentation/`: `tutorial.md`, `how-to.md` with four pages in `How-Tos/` (account, tracking, finding, people), `about.md`, `conceptual.md`, `code-comments.md` and 28 screenshots in `images/`. `Documentation/README.md` now indexes user guides, background, contributors and the technical reference. The internal docs (security, schema, deployment, compliance, subscription system, announcements, releases, tech stack) are unchanged.
- `Documentation/contributing.md` merges the earlier developer guide (hooks, code style, testing, tools, AI assistance) with the prepared contributing guide (setup, configuration, project layout, project rules, deployment, troubleshooting) into one document with a table of contents. Links are relative, the layout tree matches the repo, and the commit section says what the hook enforces (subject line up to 100 characters, body lines unchecked).
- The earlier README (feature tour, engineering highlights, project structure, quick start) is in git history before `5f1fcbb`. `Documentation/images/readme/` is no longer used by any page; `Frontend/scripts/readme-shots.mjs` still writes there.
- Checked with a throwaway script: all 166 relative links and images in the README and the Documentation pages resolve.

**2026-11-21 refactoring `routes/referral.js` and a race fix (branch `feat/time-insights`, merged into `production` on 2026-12-04):**

- `POST /api/referral/use/:code` was one 31-line handler mixing HTTP, four rules and SQL, with no tests. It now has the same seam as the streaks: `referral/repo.js` (SQL), `referral/service.js` (the rules, an outcome name), `routes/referral.js` (a factory with `auth`, `rateLimit`, `audit` and `useCode` passed in, a thin handler), `referral/useCode.js` (glue). Done in small steps with 11 characterization tests written first (now 12 with the race case), unchanged and green through every pure refactoring step; each step is logged in the (gitignored) refactoring notes.
- **Fixed: using a code twice at the same time answered 500.** The route checked "already used" with a SELECT and inserted with a second statement; two requests of one user could both pass the check and the second insert broke the unique constraint on `referrals.referred_id` (Postgres error `23505`). The data was always safe, only the answer was wrong. The insert is now `ON CONFLICT (referred_id) DO NOTHING RETURNING id` (the live table has the unique constraint, checked read-only), and the second request gets the `409` it should. Nothing to migrate.
- Tests: `referralService` (14, fake repo), `referralRoutes` (12, `app.request`, fakes passed in), and two Docker database tests (`referralRepo`, `referralRace`). Both glue functions (`loadStreaksFromDatabase`, `useReferralCodeFromDatabase`) are tested end to end in `test/db/glue.test.js` (8 tests: real `withSql`, repo, SQL and service on a throwaway Postgres, fixed clock, a stub of `check_and_complete_referral`). Still without an automated test: the mounting in `index.js` (checked by hand with a smoke script).

**2026-11-09 to 2026-11-18 streaks end to end, tooling and tests (branch `feat/time-insights`, merged into `production` on 2026-12-04; migration 049 applied the same day):**

- Pure Worker modules with tests: `src/time/dates.js` (date core), `src/insights/streaks.js` (`computeStreaks`), `src/calendar/ics.js` (ICS serializer, not wired to anything: the calendar feed is cut).
- The streak feature, built test-first in layers: `insights/repo.js` (SQL, 13 tests against a throwaway Postgres), `insights/service.js` (the visibility rule and the timezone fallback, fake repo and fixed clock), `routes/insights.js` (`GET /api/insights/streaks/:profileId`, `auth` and `loadStreaks` passed in, tested with `app.request`), `insights/loadStreaks.js` (glue, mounted in `index.js`). Visibility: own always; others only if public, not soft-deleted, no block in either direction; every denial is the same 404. Migration 049 adds `profile.timezone` and the `watch_log` date trigger (see Migration History).
- **Soft-deleted accounts:** `delete_account()` keeps the profile row and all user data (see the 2026-10-13 finding below), so the repo reports a profile with `deleted_at` set as not existing; a deleted account's streak answers 404. The data itself is not removed by this (`watch_log` still cascades only on a hard delete of the profile row).
- Frontend: `features/profile/hooks/useProfileStreak.js` + a streak element (`data-testid="streak-current"`) in the profile header (`pages/app/ProfilePage.jsx`); it shows nothing on any error, including the 404 for a denial. The Privacy Policy and the Help page mention the streak and the timezone.
- Tooling and CI for the Worker: see the "Code quality (Worker)" row in Tech Stack and `ci.yml`; developer guide in `Documentation/contributing.md`. At that time Prettier/ESLint covered only the newer modules; since 2026-12-08 they cover the whole Worker.
- Tests: unit tests (vitest, run in 4 timezones by CI), database tests (`worker/test/db/`, Docker, run by the `database` job of CI), E2E (`worker/test/e2e/`, E2E tests moved there from `tests/e2e/`; the streak test fakes the API like the real route and covers own profile, another user's allowed streak and a denied one).

**2026-10-13 documentation reality check:**

Every doc was re-checked against the code and the live DB and the docs were consolidated into the single tracked `Documentation/` folder (`docs/` and `Documentation_temp/` are gone; the root `releases.md` was removed). Fixes in this file: the admin API table (non-existent `script-logs`/`resync*`/`stats` routes removed, real `stats/*`, `referrals/leaderboard` and reward-code sub-routes listed), `GET /api/meta`, the frontend route table (`/adult`, `/users`, `/feed`, `/observe-requests`, `/notifications`, `/u/:username/{observers,observing,ratings}`), migrations 042 and 048 (031 marked applied; next number is 049), worker file layout, wrangler var defaults. In `Documentation/`: `database/schema.md` is new (generated from the live DB, replaces the mirror-era model/index/query-audit docs), `security/security.md` is a full rewrite of the threat model and controls for the Worker architecture, `deployment.md` is the Cloudflare runbook (the droplet one is retired), and `compliance/` holds the corrected GDPR records of processing, breach plan and rights-request SOP. The root README was rewritten (feature tour with screenshots from `Frontend/scripts/readme-shots.mjs`, architecture diagrams, engineering highlights). While capturing it a copy bug surfaced and was fixed: `MoviePage.jsx` rendered "Part of the The Matrix Collection Collection" because TMDB collection names already end in "Collection" (`collectionLabel()` now strips a leading "The" and only appends "Collection" when missing). Pre-migration docs that described deleted code (ingestion, Express/Sequelize, MVP plans, exam notes) were moved out of the repo to the gitignored `***WORKING FILES/retired-docs/`.

Findings from the check that are **not fixed** (code/data, not docs):
- **Account deletion is a soft delete that keeps user data.** `public.delete_account()` (reference copy `Backend/src/db/migrations/reference/delete_account.sql`) removes follows and OAuth identities, sets `profile.deleted_at`, renames the username, bans the auth user and suffixes the e-mail — it does **not** delete `user_rating`, `user_rating_history`, `watch_log`, `watchlist*`, `profile_favourite`, notifications or `audit_events`, and no cron job purges them (the only `pg_cron` job is the 90-day audit cleanup). Live check 2026-10-13: 9 deleted profiles still own 195 ratings. The in-app Help/Privacy pages say deletion removes "all associated data" — that is not what happens. **Fix written 2026-12-08 (migration 050, applied 2026-12-08):** a daily job erases closed accounts after 29 days.
- **JSON-LD injection isn't `<`-escaped.** `Frontend/functions/_middleware.js` appends `<script type="application/ld+json">${JSON.stringify(obj)}</script>` with `html: true`; `JSON.stringify` doesn't escape `<`, and the objects carry community-editable TMDB titles/overviews, so a `</script>` in one would break out of the tag. Escape `<` as `\u003c` before injecting.
- Not verifiable from the repo: `Frontend/public/_redirects` still contains an `/api/* https://api.watchpapa.tv/api/:splat 200` rule, while CI/CD notes say that proxy doesn't forward (hence `VITE_API_BASE_URL`). Cloudflare dashboard settings (Pages root dir, Workers Builds, R2 bucket location/privacy) were taken from earlier notes, not re-checked.

**2026-10-12 Supabase Pro → Free (breached-password check + encrypted nightly backups):**

Usage audit (dashboard + live DB): 18 MB DB, ~1 MB storage, <1% of every Pro quota, no Edge Functions/Realtime/MFA/SSO/image transforms/custom domain. The only Pro-only things relied on were **leaked-password protection (HIBP)** and **daily backups**; both are replaced in-repo so the plan could drop to Free — **done 2026-10-12**, project stayed `ACTIVE_HEALTHY`. Built test-first. Not yet verified on real infra: the extension-inclusive backup (fix `6da6772`) — run `db-backup.yml` once and check the R2 object is present and slightly larger than the first one; the scratch-project restore drill was deliberately skipped after the downgrade.

- `Frontend/src/lib/pwned.js` + `features/auth/lib/passwordAuth.js` — see Auth Flow. Tests: `tests/unit/pwned.test.js` (41 with `useAuth-guard.test.js`), `tests/e2e/pwned-password.e2e.test.js` (9, Playwright, all network intercepted).
- `scripts/db-backup.sh` + `.github/workflows/db-backup.yml` — see CI/CD. `tests/backup/db-backup.test.js` (23) includes a full encrypt → decrypt → restore drill and caught three real bugs (the third, missing extensions, surfaced in the real-project drill and is now a regression test): `set -e` is ignored inside a subshell in an `||` list (an empty DB "succeeded"), and `CREATE SCHEMA public;` breaks restore into a project that already has it.
- `RegisterForm`: breached-password check on **step 1** (Continue shows a loading state while it runs).
- `tests/smoke/post-downgrade.smoke.test.js` — run on Pro before and on Free after the downgrade (Auth, RLS, Storage, Worker JWT/Hyperdrive, live TMDB).
- **Legal pages updated** (`StaticInfoPages.jsx`, `LAST_UPDATED` → 12 Oct 2026): Privacy now discloses the Have I Been Pwned check (browser → HIBP, 5-char hash prefix + IP), GitHub Actions as the transient backup runner, Cloudflare R2 holding encrypted backups, and the 30-day backup retention; Help gained a "Why was my password rejected?" FAQ; About mentions the encrypted nightly backup. **Terms unchanged.** The Privacy policy's "14 days' notice on `/updates`" promise was removed (it now just says material changes are announced on `/updates`); the **Terms** equivalent was removed too (material Terms changes are announced on `/updates`, no fixed notice period).
- Pre-existing, unrelated, found on the way (not fixed): `tests/rls_tests/rls_policy_isolation.test.js` "User B cannot SELECT User A profile" fails (profiles are readable by other users now — the test is stale); `storage.objects` had **no SELECT policy**, so a user-side `storage.remove()` silently deleted nothing (fixed by migration 050); `ResetPasswordForm` flashes "Reset link needed" instead of the success text after the local sign-out.

**2026-09-08 admin bulk tier rewards + one-time upgrade popup:**

Admins previously could only change one user's tier at a time (`/admin/users`). New `/admin/tier-rewards` page grants a higher plan (Premium/Pro/Pro+) for N days or lifetime, with an optional ≤280-char message, to **all active users** or a **hand-picked set** in one action.

- **Migration 047** — `public.tier_reward` ledger table (one row per genuine recipient), `acknowledge_tier_rewards()` RPC, `notification.type` widened for `'tier_reward'`, `tier_reward_notify()` AFTER INSERT trigger. See Migration History.
- **Worker** `worker/src/routes/admin/tierRewards.js` (`validateIssueBody`, now in `worker/src/admin/tierRewardRules.js`, is a pure helper unit-tested in `worker/test/tierRewards.test.js`): `POST /` selects eligible recipients (`_tier_rank(get_effective_tier(id)) < _tier_rank(target)`, excludes the acting admin), runs `apply_tier_upgrade(...)` per recipient via `unnest(::uuid[])` and inserts the ledger rows — all in one `sql.begin()`. `apply_tier_upgrade` is upgrade-only, so users already on an equal/higher effective tier are **skipped** (no tier change, no ledger row, no popup) and reported as `skipped` in the response. `GET /` (recent batches, grouped by `batch_id`) + `GET /eligible-count?tier=` (blast-radius estimate) back the page. One audit row per action (`admin_tier_reward`, `batchId`/`granted`/`target`/counts in `body`).
- **Frontend** `pages/admin/TierRewardsPage.jsx` + `features/admin/hooks/useTierRewards.js` (issue form + user picker reusing `/api/admin/users/search` + confirm `Modal` + recent-batches `DataTable`); nav group `"Codes"` → `"Rewards"` in `AdminPage.jsx`. `components/subscription/TierRewardModal.jsx` (mounted in `AppLayout` beside `EarlyAdopterBanner`) reads the recipient's unacknowledged `tier_reward` rows directly via supabase-js (own-read RLS), shows the highest-tier one as a one-time popup (gift glyph, tier + duration/expiry + message, "Got it"), then calls `acknowledge_tier_rewards(null)` + `useCurrentUser().refresh()`. `notificationContent.js` gained a `tier_reward` case returning an `icon` (`GiftIcon`); `NotificationBell`/`NotificationsPage` render that icon instead of an actor initial for actor-less system notifications.
- **No confetti** (deliberate — asked for a restrained modal). The bell notification persists after the popup is dismissed.
- Verified: worker vitest 84 green (11 new), Frontend build + lint clean (no new problems), `tests/rls_tests/tier_reward_rls.test.js` 8 green, and the full grant→upgrade→notify chain confirmed against the live DB inside a rolled-back transaction (`premium`→`pro`, notification row created).

**2026-09-07 app-wide navigation & scroll fixes (3 commits):**

Three long-standing bugs: (1) detail pages opened mid-scroll instead of at the top; (2) browser Back re-mounted the previous page from scratch — scroll lost, infinite-scroll reset to page 1, horizontal poster-row position lost; (3) tab/filter state (Follows tab, Watchlists list, Adult/Search filters) reset to defaults on Back.

- **`components/ScrollManager.jsx`** replaces the old `ScrollToTop.jsx` (mounted once in `main.jsx`, *after* `<App/>`). Sets `history.scrollRestoration = "manual"`; keeps a module `Map<location.key, scrollY>`; on **PUSH** jumps to top pre-paint (`useLayoutEffect`), on **POP** restores the saved offset via `restoreScroll()` (rAF loop + `ResizeObserver(document.body)` retry for ≤1.5 s, aborts on any real user input), on **REPLACE** stays put, and honours `#hash` links. The outgoing entry's position is saved in the layout effect from a continuously-tracked module `lastScrollY` (not `window.scrollY`, which the browser has already clamped by the time the effect runs when the new page is shorter). RR v7 `BrowserRouter` has no `<ScrollRestoration>` (data-router only), hence the hand-roll.
- **`components/ui/PillTabs.jsx`**: the active-tab "scroll into view" now only nudges the tablist's own horizontal `scrollLeft` (via a `listRef` + `getBoundingClientRect` compare) — never `scrollIntoView()`, which was walking up to the window and yanking the whole page down when a tab strip (WhereToWatch regions, PersonPage filmography filters) mounted below the fold. This was the dominant cause of bug #1.
- **`features/content/hooks/useContent.js`**: nulls `data` synchronously on an id/locale key change (render-phase resync) so a detail→detail navigation shows the skeleton, not the previous title at the previous scroll position.
- **Detail pages** (`MoviePage`/`ShowPage`/`PersonPage`/`SeasonPage`/`EpisodePage`/`CollectionPage`): the loading/error `<AppLayout>` branches now get the same fixed-height breadcrumb trail as the loaded branch, so the ~37 px Breadcrumbs bar no longer pops in and shifts content when data resolves.
- **`hooks/useSearchParamState.js`** (new): one URL search param as view state, writes with `{ replace: true }`. Wired into `FollowsPage` (`?tab=`), `WatchlistsPage` (`?list=` + `?sort=`; auto-pick-first only when `?list=` absent, stale param tidied via effect; ids compared as strings for `PillTabs`, numeric id kept for rename/delete), `AdultPage` (`?type=`/`?sort=`/`?cat=`, one combined `setSearchParams` so a type switch can also clear a genre category), `SearchPage` (`?type=`/`?sort=` — now persist across query edits instead of resetting).
- **`lib/listCache.js`** (new): module `Map` of list/browse snapshots, 5-min TTL, 40-entry FIFO cap, in-memory (Sets/nested objects survive). `listKey(name, params)` / `readList(key, ttl?)` / `writeList` / `invalidateList(prefix)`. Keys fold in every discriminator that changes the fetched result (`uid`, `showAdult`, `localeKey`, `providersKey`, `region`, route filters, and a seed signature for recommendation rows). Wired into `useHomeData` (two keys — core rows + a seed-signature key for the Suggested rows), `useMediaBrowse`, `usePeoplePageData`, `useMyServicesPageData` (incl. the `useMergedDiscoverRow` sub-hook via a `cacheKey` prop, and the provider rows), `useAdultPageData`, `useSearch` (opt-in via `{ cache: true }` — SearchPage only, not the navbar typeahead), `useActivityFeed` + `useNotifications` (120 s TTL — "live" surfaces). Each hook: seed `useState` from the snapshot, hydrate-or-fetch on key change (warm ⇒ no network, just a background follow-state refresh), write through whenever settled data changes.
- **`components/home/MediaRow.jsx`** takes a `rowKey` prop (`AppHomePage`/`MediaBrowsePage`/`MyServicesPage` pass stable section keys, not the localised title) and calls **`hooks/useRowScrollRestore.js`** (new) — per-`location.key` × rowKey `Map` of `scrollLeft`, restored on POP with a short rAF retry. `AppHomePage` also skips its `.animate-slide-up` row entrance when `useNavigationType() === "POP"`.
- Verified with Playwright (`/movies`,`/shows`,`/people` → detail → Back): detail opens at top, Back restores vertical + horizontal scroll with **zero `/api/content` refetches**, `?type=`/`?tab=` params survive Back, REPLACE (tab tap) doesn't scroll, no console errors, no `/undefined` links.

**2026-09-07 post-launch fixes — calendar auth gate, phone calendar toggle, watchlist dead links:**

- **`/calendar` was `PublicRoute`** even though every row on it comes from the signed-in user's follows — a signed-out visitor got an empty shell. Now `ProtectedRoute` (redirects to `/login`). The phone bottom bar and desktop nav already gated the link behind auth; this closes the direct-URL hole.
- **Phone calendar was agenda-only** — grid was `hidden md:block`, agenda `md:hidden`, hard split. Added a List ⇆ Week segmented toggle on phone (`mobileView` state in `ReleasesCalendarPage`, defaults to `"list"`). Week view is a new `WeekView` component: 7 Mon–Sun full-width rows for one week, with its own ‹ / › week nav + "This week" button (`weekIdx` indexes into that month's `toWeeks(buildCalendarDays(...))` rows; navigating past an edge rolls `year`/`month` to the adjacent month). Pad slots (a week straddling a month boundary) render greyed with `—` since `useCalendarData` only loads the selected month. The desktop month grid was extracted into a `GridView` component but is otherwise unchanged; there is no phone month-grid view (a 7-col grid is unreadable at phone width — hence week rows instead).
- **Watchlist cards linked to `/movies/undefined` (and `/shows/undefined`).** `WatchlistsPage`'s `ItemGridCard` still read `item.movie_id` / `item.show_id` — columns that stopped existing after the TMDB-live migration (migration 029; `useWatchlistItems` selects `media_type, tmdb_id` only). Fixed the detail link and the `AddToWatchlistButton entityId` to use `item.tmdb_id`. The "10 s to load" the user saw was `MoviePage` mounting with `id="undefined"` and grinding through a doomed Worker fetch before erroring — the broken link and the slowness were the same bug.

**2026-09-07 "Popular" never visibly refreshed:**

- **Root cause was TMDB, not our cache.** `movies-popular`/`shows-popular` were served from `/discover/{movie,tv}?sort_by=popularity.desc`, which sorts by TMDB's raw `popularity` float — a slow-moving average whose top ~20 stays near-identical for days. Verified our Worker output was byte-identical to a live TMDB call (the 6 h `cacheTtl` was expiring correctly); `/movie/popular` returns the same static list. `/trending/{movie,tv}/day` genuinely rotates.
- **Fix:** repointed those two list kinds at `/trending/{movie,tv}/day` (`worker/src/tmdb/lists.js` — plain `path`, no `discover` spec). `/trending` has no keyword-exclusion param, so they now rely on the Worker-side `filterNsfw()` post-filter (`adult` flag + title regex) like the other plain-list kinds; `backfillShowStatus()` still runs in the non-discover branch so follow-gating is unaffected. TTL kept at 6 h.
- **Frontend:** `features/home/hooks/useHomeData.js` `popular` no longer re-sorts the merged movie+show list by `tmdb_popularity` (which would undo trending order) — it interleaves the two feeds preserving each one's trending order. `/movies` + `/shows` (`useMediaBrowse.js`) already render server order, no change.

**2026-09-05 post-launch fixes + My Services promoted to primary nav:**

- **Critical: existing users could get permanently trapped on `/complete-username`.** `App.jsx`'s boot-time profile fetch treated any failure — a query error, or a row that came back `null` (e.g. a transient RLS/replication timing gap) — as "this account has no username," forcing `needsUsernameSetup = true`. Every other route goes through `PublicRoute`, which redirects there whenever that flag is true, so one bad fetch trapped a real user with a perfectly good username on every navigation attempt. Checked Supabase's logs first (no errors on `profile` in the relevant window) before concluding this was a frontend defensive-coding gap, not a migration-caused regression — migrations 044–046 don't touch `profile`'s RLS or the columns this fetch reads. Fixed by leaving the flag untouched on either failure instead of asserting the user needs setup.
- **Sticky detail-page sidebar could permanently hide "People you observe."** `position: sticky` pins an element at a fixed screen position while "stuck" — it does not reveal more of itself as you keep scrolling. With no height cap, a poster + rating card whose collapsible panels (rating history, observed ratings) expand in place could grow taller than the viewport, hiding whatever sat below the fold until the sidebar happened to un-stick near the very bottom of a long page. Capped the sticky column's own height to the viewport with its own internal scroll, so expanding a panel scrolls the sidebar instead of hiding the rest of it.
- Widened the sticky sidebar 240→264px (260→284px at `xl`) — the 5-heart rating row needed right around the old 208px of usable space, a zero-margin fit that any rendering variance could overflow into the content column next to it (flex children don't clip by default).
- **My Services promoted from the More▾ dropdown to the always-visible top-level browse nav** (`Popular · Movies · Shows · People · My Services`) — verified with a live Playwright check across 768–1536px (`scrollWidth` vs `clientWidth`, the same overflow check `screenshot-matrix.mjs` uses) that this doesn't reintroduce header overflow.
- **Phone bottom tab bar's middle slot** is Search by default, but Pro+ accounts (the tier that can actually use My Services) default to that instead; migration 046 (`setting_bottom_tab_middle`) lets Pro+ switch back via `Settings → Preferences` — the row is hidden below Pro since there's nothing to toggle.
- Redesigned `MediaShareModal`/`ProfileShareModal` and the generated media share card — see the phase-9 entry below for detail.

**2026-09-05 2026-redesign phase 9 — footer pages truth check + share modal redesign:**

- Cross-checked `StaticInfoPages.jsx` (About/Help/Privacy) and `SubscriptionPage.jsx` against the actual shipped redesign (phases 0–8) and fixed everything that had drifted: the Help page's header/nav description (was pre-redesign: Search as a nav link, Collections/My Services as top-level items, a hover-opened profile menu) now matches the real header (Popular/Movies/Shows/People + More, click-only account menu) and gained a section on the phone bottom tab bar, which wasn't documented anywhere; rating controls corrected from "Add new rating"/"Clear rating" to the actual button labels "Change"/"Clear"; the Watched section rewritten for the new chip → popover/sheet "rewatch diary" (was: inline "+" button, expandable list); "Adult tab in header" → "Adult tab in navigation" (matches the settings toggle's real label); every `Settings → X` reference checked against `SettingsPage.jsx`'s actual section list and two wrong ones fixed (`Settings → Data` → `Settings → Your data`, `Settings → Plan` → `Settings → Plan & rewards`). `SubscriptionPage.jsx` was already accurate — no changes needed.
- Privacy's "Security logs" section only described sign-in/follows/referrals/reward-claim logging with a flat 90-day retention — badly stale after migration 044's audit coverage. Rewritten as "Audit and security logs" describing the real scope (ratings, watchlists, favourites, follows/observe, blocks, profile/settings changes, referrals, rewards, admin actions on the account), and retention split honestly: our own `audit_events` table (90 days, verified live against the `audit-events-90d-cleanup` pg_cron job) vs. Supabase's own `auth.audit_log_entries` (its own retention, not controlled by us — empirically confirmed via a live query that it holds 132+ days of history, so no specific number is claimed for it).
- Updated the live "🌍 Streaming, suggestions..." `/updates` announcement (already published, not the archived one) with a new "🎨 A redesign, top to bottom" section — navigation, sign-up, detail pages, settings, profiles, share cards. Admin/audit-log work deliberately left out as internal, not user-facing. Two now-wrong mentions inside the existing post ("Add new rating" → "Change", "Adult tab in the header" → "in the navigation") were also fixed in place.
- Redesigned `MediaShareModal`/`ProfileShareModal` (Phase 7's sweep table listed both but never actually touched either) onto `Modal`/`Button`/`PillTabs`, and enlarged both — the preview was a postage-stamp thumbnail. Rewrote `generateMediaShareCard.js`'s canvas template with a type badge, a proper poster frame (drop shadow + ring), genre pills, a quote-card caption treatment, and a dotted footer matching the profile card; fixed a real bug where long titles were hard-truncated character-by-character with no ellipsis. That redesign introduced its own overflow bug (poster was a fixed multiple of its width regardless of what was drawn below it, so a 2-line title pushed content into the footer) — fixed by computing every below-poster section's height up front and sizing the poster to exactly whatever's left.
- `ContentHero` (home page): the backdrop's fade-to-transparent used the bare `transparent` keyword (`rgba(0,0,0,0)`), which drags the RGB channels toward black as alpha drops — a visible muddy band where the fade was doing its work. Fixed by fading to the same color at alpha 0 instead. Also gave the hero a fixed `min-height` (was: height varied with the featured title's line count) and increased the blur backdrop's overshoot so the blur feather never hits a hard clip.
- `DetailPageLayout`: `html`/`body`'s `overflow-x: hidden` forces the other axis to compute as `auto`, turning them into a scroll container that `position: sticky` anchors to — silently breaks sticky in several browsers (Safari especially). Switched to `overflow-x: clip`, fixing sticky site-wide. The slim title bar that replaces the hero once scrolled past was `lg:hidden` (desktop just lost the title with nothing replacing it) and, being `fixed`, reserved no space for itself — content row and the sticky sidebar's top offset now account for it.

**2026-09-05 audit log: cover every user/admin action (migrations 044/045, 2026-redesign phase 8):**

- Before this, `audit_events` only had two Worker-side writers (`referral`, `rewards`) and the follow/unfollow DB triggers from migration 002 — roughly 2 of 18 Worker mutations and none of the ~75 direct-Supabase writes (ratings, watch log, watchlists, favourites, profile/settings, social) were recorded. Migration 044 closes both gaps: see its row in "Migration History" above for the full trigger/column list.
- **Worker side:** `audit.js`'s `auditLog(action, fields=[])` middleware changed its default from *record the whole body* to *record nothing unless a field is explicitly allowlisted* (a footgun — any route that ever carries a secret would have logged it) and now also records `status`, `source='worker'`, and whatever a handler attaches via `setAudit(c, {targetUserId, extra})`. Applied to all 16 previously-unaudited routes: every `admin/users.js` and `admin/rewardCodes.js` write, `announcements.js`/`admin/announcements.js` create/edit/archive/restore/delete, and `import.js`'s `/resolve` (counts only) and `/commit`. `import.js`'s `/commit` was restructured to run its `user_rating`/`watchlist_item` inserts inside one `sql.begin()` transaction (previously separate statements) so a single `SET LOCAL watchpapa.audit_skip='1'` reliably suppresses the DB row-triggers for the whole batch — the route logs one `import_committed` summary row instead; this also made the batch atomic, a side effect of the audit work worth knowing about.
- **New registry:** `worker/src/auditActions.js` (~66 actions grouped by account/privacy/social/ratings/lists/rewards/import/admin/content) backs `GET /api/admin/audit-log/actions`; the audit-log route now 400s on an unknown `action`/`source` filter instead of silently ignoring it, and gained `user_id`/`target_user_id`/`path`/`source` filters. A new read-only `GET /api/admin/audit-log/auth` tab reads Supabase's own `auth.audit_log_entries` (sign-in/out, OAuth, password recovery, token refresh, user deletion) — the Hyperdrive role already has `SELECT` on it, confirmed before assuming a grant was needed.
- **DB side (migration 044):** one generic `SECURITY DEFINER` trigger (`audit_row_change()`) on 9 user-data tables, a `profile` trigger emitting one row per changed *group* (never the whole row) plus `account_deleted` on soft-deletion, and a statement-level trigger so clearing 50 notifications is one `notifications_cleared` row, not 50. `audit_events` gained `status`/`target_user_id`/`source` + 3 indexes.
- **Hotfix (migration 045):** `audit_notifications_cleared()`'s actor fallback used `min(recipient_id)`, but Postgres has no `min()` aggregate for `uuid` — every bulk notification clear raised `function min(uuid) does not exist` and rolled back until this was caught by `tests/rls_tests/audit_triggers.test.js` and fixed with `(array_agg(recipient_id))[1]`.
- **Verification:** `worker/test/audit.test.js` (middleware + registry, 7 tests) and the new `tests/rls_tests/audit_triggers.test.js` (6 tests, run with rolled-back transactions against live Postgres as the `authenticated` role) both green. The pre-existing `rls_policy_isolation.test.js` has one unrelated failure (`User B cannot SELECT User A profile`) predating this work by months (May 2026) — profiles are now intentionally publicly viewable (`/u/:username`), the test just never got updated for that.
- `AuditLogPage.jsx`/`useAuditLog.js` rewritten: App events / Auth events tabs, filters and action colours driven entirely by the registry (no more hard-coded `ACTIONS`/`ACTION_COLOR`), row → detail modal, "Open in User Lookup" link.

**2026-09-05 footer pages refresh + feature announcement:**

- `pages/app/static/StaticInfoPages.jsx` (About / Help / Terms / Contact / Privacy) and `SubscriptionPage.jsx` rewritten against the real feature set: live-TMDB architecture (no DigitalOcean, Cloudflare hosts site + API), JustWatch attribution, language/region/title-mode settings, Where to watch + watch regions (all tiers) vs streaming-service picking / My Services / "On Your Services" rows (Pro+), Suggested for you (seeds = ratings ≥6 + watched), home-row customisation, unified `/search`, collections + certifications, rewatch diary, rating history + "Add new rating", avatars (poster any tier, upload Pro+), poster download, filmography controls, follow gating, adult-content controls (18+ via DOB, NSFW keyword filter, blur, Adult tab), observe/activity/notifications/private/block, share cards, Letterboxd import / CSV export, OAuth (Google/GitHub), 90-day username cooldown, delete account. Plans table gained Watchlists / Profile stats / Streaming services / Custom avatar rows. Dropped the unverifiable "referral must complete within 30 days" claim (no expiry job exists — `referrals.status='expired'` is never set); the friend's tasks are 3 follows + 2 sign-in days (`check_referral_tasks`). `<li>` contents are wrapped in `<span>` because `InfoPageShell` makes each `li` a flex row for the accent bullet — mixed text + `<strong>` children would otherwise become separate flex items.
- **Announcement drafted in the `announcements` table as `archived = true`** (title "🌍 Streaming, suggestions, your language & a rewatch diary — the biggest update yet", author = admin). Left hidden on purpose: at the time of writing `production` was 3 commits ahead of `origin/production` (My Services/collections/certifications, rewatch diary/rating history, RLS audit), so publishing would have announced undeployed features. Publish after deploy via `/admin/announcements` → restore, or `UPDATE announcements SET archived = false, updated_at = now() WHERE archived AND title LIKE '🌍 Streaming%'`. Body HTML also saved at the session scratchpad `announcement-2026-09.html`. Post style convention (matches the two earlier posts): emoji `<h2>` per feature, `<ul><li><p>` lists (RichTextEditor output shape), `<hr>` + sign-off line.

**2026-09-05 RLS/access-control audit (migration 042):**

- Every `public` table confirmed RLS-enabled with correctly-scoped policies (cross-checked migration files against live `pg_policies`/`pg_class` and the Supabase security advisor, not just the SQL source — `profile`/`handle_new_user` live entirely outside the migrations folder, created directly in the dashboard). Two real gaps found and fixed:
- **Three SECURITY DEFINER trigger functions were callable via `/rest/v1/rpc/<name>` by `anon`/`authenticated`** — `guard_avatar_tier()` (033), `guard_watch_providers_tier()` (034), `log_user_rating_change()` (039) each only did `REVOKE ALL ... FROM PUBLIC`, which doesn't touch the direct EXECUTE grant Supabase's default privileges give anon/authenticated on every new function (the `PUBLIC` pseudo-role and a direct per-role grant are separate). Sibling trigger functions (018, 020) already followed the correct pattern — `REVOKE EXECUTE ... FROM anon, authenticated`. Not practically exploitable (Postgres refuses to run a `RETURNS TRIGGER` function outside trigger context) but inconsistent and advisor-flagged. Fixed for these three plus two pre-existing dashboard-only functions (`handle_new_user`, `clean_audit_events_on_profile_delete`).
- **`reward_codes`'s "active codes read" policy (009) let any authenticated user `SELECT` every active/unexpired promo code's literal value** — no frontend reads this table and no redeem/claim RPC exists yet anywhere in the migrations, so it served no purpose except letting any user list and pre-empt codes meant for controlled/individual distribution. Dropped; a future redeem flow should validate a submitted code via a SECURITY DEFINER RPC (same pattern as `can_view_ratings` gating `user_rating`) instead of exposing the table.

**2026-09 My Services page, infinite "Suggested for you", collections, certifications:**

- **New `/my-services` page** (`MyServicesPage.jsx` + `features/myServices/hooks/useMyServicesPageData.js`) — the full browse-page version of the "…On Your Services" home rows: merged movie+show Popular, Top Rated (`sort=rated` on `/discover/:type` — the param already existed, unused outside the `/adult` page until now), Suggested For You (`resultsOnMyServices` from `/api/content/recommendations`, paginated), and one **"Popular on `<service>`"** row per provider the user picked (not personalized — same discover mechanism as Popular, just `with_watch_providers` narrowed to that one provider; provider names via `useWatchProviderList()`). Gated on Pro+ tier + at least one provider/region picked (same rule as picking providers at all in Settings) — shows an upgrade or setup prompt otherwise. Linked from a new `Navbar.jsx` nav item, ordered Popular/Movies/Shows/Collections/People/My Services/Search.
- **"Suggested for you" is now real infinite scroll**, not a fixed 24-item cap. `POST /api/content/recommendations` accepts an optional `page` (default 1) and re-fetches each seed's TMDB `/recommendations` at that TMDB page instead of always page 1. The endpoint stays stateless/per-user/never-edge-cached, so the Frontend (`useHomeData.js`) keeps a running set of every id already shown and folds it into `exclude` on each call — that's what keeps later pages from repeating earlier ones. `hasMore` flips false once a page comes back empty (that seed pool is exhausted). Both home rows ("Suggested For You" and "Suggested For You · On Your Services") and the My Services page's own Suggested row use this.
- **TMDB collections wired up, as two pages** — new `GET /api/content/collection/:id` (+ `/collection/:id/translations` as an overview-fallback source, same spirit as the movie/show detail routes' extra en-US fetch) backs `/collections/:id` (`CollectionPage.jsx`, a `MediaGrid` of the collection's films with real follow state). `normalizeMovie()` passes `belongs_to_collection` through as `collection` (free — already in the `/movie/{id}` response); `MoviePage.jsx` links to it. New `/collections` is a **search** page (`CollectionsPage.jsx` + `features/collection/hooks/useCollectionSearch.js` + new `GET /api/content/search/collections` wrapping TMDB `/search/collection`) — TMDB has no "browse all collections" endpoint, so there's no default list, only search results (new `components/detail/CollectionCard.jsx`, poster+name only). TMDB collections are movie-only.
- **TMDB certifications wired up** — new `GET /api/content/certifications` wraps `/certification/{movie,tv}/list` (static reference data, cached 7d). Per-title certification comes free off data already fetched: movie detail already appends `release_dates` (which carries `certification` per release), and the show detail route now also appends `content_ratings`. `normalize.js` `certificationForRegion()` picks the value for the same `region` used for regional release dates; `MoviePage.jsx`/`ShowPage.jsx` render it as a "Certification:" label + badge next to Genres, with the TMDB `meaning` as a tooltip (`lib/certifications.js`). Detail pages only — not added to list/discover/batch cards (would need a new `append_to_response` on every browse call for a feature that wasn't asked for there). The badge links to a new footer page, `/certifications` (`CertificationsInfoPage` in `StaticInfoPages.jsx`), explaining what a certification is with a per-country lookup table built from the same catalog endpoint.
- 6 new `worker/test/normalize.test.js` cases for `certificationForRegion`/`collection`/`normalizeCollection`; full worker suite (66 tests) and `Frontend` build verified green; new endpoints hand-verified against live TMDB via `wrangler dev`.

**2026-09 hidden "Adult" page + NSFW poster blur:**

- **New `/adult` route + Navbar link, behind two switches** — "Show adult content" (`showAdult`, migration 032) is the *general* switch: nsfw titles appear inline in browse/search/home. The "Adult" header tab is a *separate* opt-in on top of it (`showAdultTab`, migration 037, default off — Settings → Preferences → "Adult tab in header", only offered once `showAdult` is on). The nav item (styled red, desktop row + mobile menu) renders only when **both** are on; `AdultPage.jsx` self-guards the same way (`<Navigate to="/" replace />`), since a direct/bookmarked URL visit skips the Navbar entirely. First visit (per browser tab — `sessionStorage`) shows a warning interstitial ("You're about to view adult content" + continue/back) before any poster renders; posters on this page are never blurred (`MediaCard`'s `blurDisabled` prop) since the warning is the gate here, not the blur.
- **`/adult` page = one filterable/sortable grid** (`features/adult/hooks/useAdultPageData.js` + `MediaGrid`, follow + load-more wired): type pills (Movies/Shows), a category `<select>` (NSFW keyword categories from `/api/content/adult/categories` — Adult film / Adult parody / Softcore / Erotic / Pink film / Hentai / Sexploitation — plus the regular genres for the current type, applied *within* adult titles), and a sort `<select>` (Most popular / Highest rated / Newest). Still no home-page-style reordering/customization — it's a browse, not a second home page.
- **Worker: `/discover/:type` gained `adult_only=1` / `keyword=` / `sort=`** (`tmdb/discover.js` `discoverParams`, `parseDiscoverSort`; `nsfw.js` `withKeywordsParam()`, `NSFW_CATEGORIES`, `parseNsfwKeywordIds()`). `adult_only` passes `with_keywords` = the curated NSFW set (or one validated category subset) instead of excluding it. Free correctness property: `discoverParams()` still adds its own `without_keywords` whenever `include_adult` is off, and since both params carry the *same* ids, TMDB returns zero matches unless the request already has adult content on — no separate gate needed. `sort=rated` adds a `vote_count.gte=20` floor so two-vote 10/10s don't top the list. (An earlier iteration used two `LIST_KINDS`, `adult-movies`/`adult-shows`; replaced by these params once the page needed categories + sorting.)
- **Where to watch: "available in other countries"** — `components/detail/WhereToWatch.jsx` now knows the difference between "user picked no regions" (unchanged: plain region `<select>`) and "user picked regions but this title streams in none of them": the latter shows an amber notice naming the missing countries + a "See where it's available" button opening a popup over every region that *does* have data — ←/→ buttons or arrow keys step through countries, a search box jumps to one by name or code, and the Stream/Free/Rent/Buy buckets render identically to the main panel (shared `RegionBuckets`). When the chosen regions do have data, a small "Other countries (N)" link in the footer opens the same popup over the remaining ones. Country names come from the browser's `Intl.DisplayNames`. `lib/watchRegions.js` picks the country shown (checked on every render, because the settings can arrive after the title) and writes the sentence naming it when only one chosen country has the title, since there are no tabs then. The popup is **portaled to `<body>`** — `ContentPanel` uses `backdrop-blur`, which makes the panel the containing block for `position:fixed`, so rendered in place the overlay was clipped to the panel and sat under the sections below it. Any future modal opened from inside a `ContentPanel` needs the same `createPortal`.
- **NSFW poster blur** — new `profile.setting_blur_nsfw_posters` (migration 036, default `true`) / `usePreferences().blurNsfw`. `MediaCard` gained an `nsfw` prop (threaded through `useHomeData`/`useMediaBrowse`/`SearchPage` card-item builders) — when `nsfw && blurNsfw`, the poster renders blurred with a per-card "18+ · Tap to reveal" overlay (click un-blurs just that card, doesn't touch the setting). Settings gained a "Blur NSFW posters" toggle, shown only once "Show adult content" is on. The `/adult` page opts every card out via `blurDisabled` (see above) — blurring adult titles on the page that exists specifically to show them would be pointless.
- **Fixed: no way to unlock "Show adult content" at all for some accounts** — both that toggle and the new Adult tab are gated on `profile.is_adult`, which `App.jsx` only ever auto-computes (age ≥18) from `profile.date_of_birth` — and there was **no UI to set `date_of_birth` after signup** if it came back empty (older OAuth sign-ins mainly; `date_of_birth` has been nullable for Google/GitHub since migration 028, with the intent that `/complete-username` collects it, but that page only triggers for a missing *username*, not a missing DOB). New "Date of birth" row in Settings → Profile: a one-time date input when it's unset (writes `date_of_birth` + the derived `is_adult` together, so the "Show adult content" row unlocks immediately, no reload), read-only display once saved. No RLS/trigger change needed — `profile_update_own` and the `guard_profile_sensitive_columns` deny-list (migration 010, `role`/`referral_code` only) already allow it.

**2026-09 header search redesign + unified `/search` results page:**

- **Header search is now split by breakpoint** instead of one icon-toggle everywhere: at `lg:`+ (desktop) a thin, always-visible `SearchBar` sits at the right edge of `Navbar.jsx` (new `dense` prop — smaller padding/text/icon insets — and `maxWidthClass` prop so the Navbar instance can be narrower than the default 560px inline usages); below `lg:` it stays the icon-toggles-a-full-width-dropdown-panel pattern from the original header-search change (now `lg:hidden`). Both the results dropdown and the mobile toggle panel are solid (`bg-[#141728]` / `bg-[#0d0f1e]`, no opacity/blur) — the previous translucent dropdown was hard to read over page content.
- **Fixed: the dropdown reopening itself on `/search`** — `SearchBar` mounts with a non-empty `value` there (from the URL's `?q=`), and the old open-condition (`trimmed.length >= 2 && status !== "idle"`) was satisfied purely by that prop, popping the suggestions open on every load/navigation on top of the full results grid already on the page. Fixed with a `hasInteracted` gate (only set `true` inside the input's own `onChange`/`onFocus`) — the dropdown now only opens in response to an actual keystroke or focus, never from a prop-derived value alone. On top of that, `SearchPage`'s own `SearchBar` now passes `showDropdown={false}` — the typeahead dropdown is pointless there since the full results are already rendered below it.
- **`/search` results page rewritten** — previously three fixed Movies/Shows/People sections, each capped at 15 items with no sort/filter/pagination. Now one unified movies+shows grid ordered by relevance by default (TMDB's own `/search/multi` ranking), with a type filter (All/Movies/Shows/People, `FollowsPage`-style pill tabs, counts per type) and a client-side sort select (Most relevant/Popularity/Highest rated/Newest/Title A-Z — TMDB search has no server-side `sort_by`), plus a "Load more" button backed by real pagination instead of a hard cap. **People stay in their own section** below the media grid (poster cards and person cards don't mix well, and rating/date sorts mean nothing for a person) — still relevance-ordered, still part of the same paginated result set.
- **Worker: `/api/search` now calls TMDB's `/search/multi`** instead of three separate `/search/{movie,tv,person}` calls merged and capped client-side — one call already returns a relevance-ranked, type-mixed list with native `page`/`total_pages`. `normalizeSearchResults()` was rewritten for the new single-response shape (`worker/src/tmdb/normalize.js`); order is preserved as-is (that TMDB ranking *is* the "most relevant first" behavior). See API Route Map above for the new response shape.
- **`useSearch.js`** no longer re-sorts by popularity client-side (trusts the Worker/TMDB order) and now tracks `page`/`totalPages`, exposing `hasMore`/`loadMore`/`isLoadingMore` alongside the existing `{results, isLoading, status}` shape so `SearchBar`'s dropdown (which just caps to 8 and ignores pagination) didn't need to change its consumption pattern.
- **Search results now carry follow-gating too** — `SearchPage`'s `MediaCard`s pass `followBlockedLabel={followBlock(item.type, item)}` (see "Follow gating" below), same as browse/home rows. TMDB's `/search/multi` never returns a show's `status`, so `/api/search` runs the same `backfillShowStatus()` used for browse/discover rows (generalized with an `idKey` param since search results key the tmdb id under `tmdbId`, not `id`) — one bounded, edge-cached `/tv/{id}` lookup per show result missing `status`, capped by the existing `SHOW_STATUS_BACKFILL_MAX` wrangler var. Released movies and ended/canceled shows are both gated on `/search`, same as everywhere else.

**2026-09 search moved into the header:** a magnifying-glass icon in `Navbar.jsx` (always visible, both logged-in and guest) toggles a full-width dropdown panel holding the existing `components/home/SearchBar.jsx` — same interaction on phone and desktop, no separate mobile-only treatment needed since the panel is just full-width by default. Closes on route change (picking a result or hitting Enter), an outside click (reuses the header's existing click-outside effect), or Escape. `SearchBar` gained an `autoFocus` prop (default off, so its other inline usages on `AppHomePage`/`MoviesPage`/`ShowsPage` are unaffected) so the input is focused the moment the dropdown opens.

**2026-09 fix: ended/canceled shows still followable from browse rows:**

- Root cause: TMDB's list/discover/recommendations responses never include a show's `status` — only the full `/tv/{id}` detail payload does. Every browse row (Popular, Popular · On Your Services, Coming Soon, Movies/Shows, Suggested For You) builds its show cards from list-shaped data, so `card.status` was always `null` and `lib/followGate.js` `showFollowBlock()` could never detect an ended/canceled show (e.g. Better Call Saul stayed "Follow"-able everywhere except its own detail page, which does use full detail).
- Fix: new `tmdb/discover.js` `backfillShowStatus()` — one bounded extra `/tv/{id}` lookup per show card missing `status`, edge-cached at `TTL.show` so it's cheap after the first cold hit for a popular title. Wired into `runDiscover()` (covers every discover-backed row), the non-discover `/list/:kind` branch, and `/api/content/recommendations`. New wrangler var `SHOW_STATUS_BACKFILL_MAX` (20); `RECOMMENDATIONS_PROVIDER_CHECK_MAX` lowered from 25 to 15 to keep the combined subrequest count under the Free-plan ceiling. 3 new tests in `worker/test/discover.test.js`.

**2026-09 home page customization + "mark as watched" + fixes:**

- **"Popular on my streamings" renamed to "Popular · On Your Services"** to match "Suggested For You · On Your Services" — both now follow one `· On Your Services` suffix convention (`lib/homeRows.js` `HOME_ROW_LABELS`).
- **Home page rows are now user-controllable** — migration 035 adds `setting_home_row_order`/`setting_home_hidden_rows` to `profile`. New `lib/homeRows.js` is the row registry (stable keys, default order, labels — keys are independent of display text so a rename never breaks a saved order); `AppHomePage.jsx` renders `effectiveHomeRowOrder(homeRowOrder)` filtered by `homeHiddenRows` instead of a hardcoded array. New "Home page" section in Settings (`HomeRowsEditor`) with up/down reorder buttons and a show/hide toggle per row — no drag-and-drop dependency, free for every tier.
- **Show progress.** `useShowProgress(show, session)` reads the watches and ratings of one show and
  `showProgress` (`lib/watchProgress.js`) counts the aired episodes seen, per season and without
  specials: an episode once logged or rated, a season or the show as a whole, the latter only for
  seasons started by that day. A mark on a season or show stands for the episodes out on its day
  (`seasonsToDate` names the seasons whose air days must be read). `watchlist/WatchProgress.jsx` draws it on the show and season pages.
  **Mark where you are up to** (`watchlist/CatchUpModal.jsx`) logs everything up to a chosen episode
  in one insert: earlier seasons whole, then single episodes (`catchUp`), with Undo. "Watched on" dates the
  rows, or "I don't remember when" leaves them undated (`catchUpRows`); undated is the default on the show
  page, today on the list pages, where it logs a binge.
- **Watch diary (`watch_log`, migrations 038 and 051).** Each (re)watch is one row; `watchlist_item.watched` is a legacy flag it replaced. `useWatchLog({mediaType, tmdbId, showId, seasonNumber, episodeNumber, seasons}, session)` serves all four kinds of title and `components/watchlist/WatchedPanel.jsx` draws it, as a `Popover` or on phones a `Sheet`:
  - **Movie, episode:** unwatched, one tap logs today. Watched, a green "Watched N×" chip opens the diary: another dated watch, and the history with remove.
  - **Show, season:** the button opens a form with "Started" and "Finished". Without a finish the row is unfinished: the chip reads "Watching", and the diary offers "Finish". Only a finished watch counts (activity, figures, streak), as one watch on its finish day.
  - **No date** (`is_undated`): "I don't remember when", under the buttons for an unwatched movie or episode (`UndatedPrompt`) and inside every diary. It counts as watched and in the profile totals, never on a day (activity, month and year figures, streak). A whole completed by such a part has no dates.
  - **Parts add up, and nothing is stored for it** (`src/lib/watchProgress.js`): a season shows as watched once as many different episodes are logged as it has; a show once every numbered season with episodes is, as a season or by episode. Removing an episode undoes it. The profile's "Shows" and "Seasons" figures count only logged rows, not these.
  - **Watchlists:** a finished watch of a movie or show removes it from every list, and so does the season or episode that completes a show (`leaveWatchlistsIfShowCompleted`; a rewatch completes nothing). A single season or episode changes nothing about the show.
  - **Ratings:** the first rating of a movie, show, season or episode logs a watch of exactly that (`ensureWatchLogSeed`). `WatchlistsPage`'s "Watched" button finishes the show you are watching, or logs today.
  - Re-adding a watched title to a watchlist upserts on `(watchlist_id, media_type, tmdb_id)`, since a legacy `watched=true` row can already occupy that slot.
- **Rated ⇒ shown as watched, but never permanently.** Rating something seeds the first `watch_log` entry once (`features/watchlist/lib/watchLog.js` `ensureWatchLogSeed`, called from `useRating.js`'s `setRating` — reordered to run *before* `removeFromWatchlistsOnRating` in the same call, since `useWatchLog.js` reloads on the `watchpapa:watchlist-item-removed` event that removal dispatches, and the seed row needs to already exist when that reload fires). It's a no-op if a log entry already exists, so it never fabricates a rewatch on a later re-rating, and it's never re-seeded after that — **`WatchedPanel`/`useWatchLog.js` trust `count` alone once loaded** (`impliedWatched` — from a rating, or `useShowCompletion.js`'s show-fully-rated-via-seasons/episodes case — is only a same-tick placeholder while `loading` is still true, so rating something shows "Watched" instantly instead of flashing "Mark watched" first). This split matters: an earlier version had `useWatchLog.js` itself auto-re-insert an entry any time it saw `impliedWatched` true with nothing logged, which meant a rated title could never be shown as unwatched again — removing its one log entry just brought it right back. Legacy ratings that predate `watch_log` are handled once, up front, by migration 040's backfill instead of a live per-render check. A show counts as rated via `useRating("show", …)` **or** `useShowCompletion(showId, seasons, session)`, which treats a show as fully rated once every real (non-special) season is covered by a season-level rating or a full set of episode-level ratings — without the show entity itself ever being rated (note: unlike direct movie/show ratings, this path has no `ensureWatchLogSeed` equivalent, so such a show only gets a real logged date once the user manually logs one or rates the show directly). See "Suggested for you" above for the matching exclude-list change.
- **Rating history (`user_rating_history`, migrations 039 + 041).** A `log_user_rating_change()` trigger on `user_rating` (SECURITY DEFINER, same convention as `audit_user_follow_change`) logs the initial value and every later change — not clears. `components/rating/RatingHistoryPanel.jsx` (right under `RatingSidebar`) only renders once there are **2+** entries (i.e. the rating has actually changed at least once); a never-edited rating has nothing to add beyond what `RatingSidebar` already shows. Each entry has a remove (✕) — `features/rating/hooks/useRatingHistory.js`'s `removeEntry(id)`, backed by migration 041's own-row DELETE policy (039 only allowed clients to SELECT) — which edits the historical record only, dropping back below the 2-entry threshold hides the panel again.
- **`RatingSidebar.jsx` no longer lets a stray click silently overwrite an existing rating.** Once rated, the hearts go static (no hover-preview, no click handler) and two buttons appear instead: "Add new rating" (re-enables the live hearts to pick a new value — same interaction as the initial, unrated state) and "Clear rating". Unrated titles are unaffected — hover/click still sets the rating directly, same as before.
- **Fixed a duplicated release-date display** on `MediaCard` — the gold "NOV 2026" pill overlay and the text line below the title both rendered `releaseLabel` for upcoming titles; the text line now only shows for the "Airing" case, which has no pill.

**2026-09 "Suggested for you" recommendations + streaming-provider Pro+ gate:**

- New `POST /api/content/recommendations` — no ML of our own, aggregates TMDB's own `/movie|tv/{id}/recommendations` across the user's seed titles, ranked by cross-seed hit count. New `features/home/hooks/useSuggestionSeeds.js` (ratings ≥6/10 + watched watchlist items → seeds; every rated/watchlisted/followed title → exclude list) and two new home rows in `useHomeData.js`/`AppHomePage.jsx`: **"Suggested For You"** and **"Suggested For You · On Your Services"** (the same ranked list, filtered to titles on the user's chosen providers — Pro+ only by inheritance, see below). New wrangler vars `RECOMMENDATIONS_MAX_SEEDS` (8, later lowered to 6) / `RECOMMENDATIONS_PROVIDER_CHECK_MAX` (25, later lowered to 15) bound the Worker's subrequest cost. No DB migration — reads only existing `user_rating`/`watchlist_item`/`user_followed_*` tables.
- **Choosing specific streaming services ("My streaming services" in Settings) is now Pro/Pro+/God only** — migration 034 `guard_profile_watch_providers_tier` trigger rejects the write server-side, not just a UI lock. Watch *regions* stay open to every tier. This is also why the new "…On Your Services" row and the earlier "Available on your services" / "Popular on my streamings" rows are all effectively Pro+-only: they only render once providers are set.

**2026-09 user avatars:**

- New `profile.avatar_type` (`default`\|`poster`\|`upload`, migration 033). Default is the plain username-initial circle the app always used; any tier can pick a TMDB **movie or show** poster as their avatar (`components/ui/MediaSearchModal.jsx`, shared with `FavouritesEditor.jsx`; `AvatarPicker.jsx` originally restricted this to movies only, lifted since — the DB column, the modal, and `useEditProfile.js` never actually enforced that restriction, it was UI-only); Pro/Pro+/God can upload and crop a custom photo (`react-easy-crop`, `components/profile/AvatarPicker.jsx`, `lib/cropImage.js`) to the new public `avatars` Storage bucket. Tier is enforced server-side by both a `guard_profile_avatar_tier` trigger and the bucket's own RLS — the client-side lock is UI-only. (A generated-identicon default was tried and replaced with plain initials — not liked.)
- New shared `components/ui/Avatar.jsx` replaces the old "first letter in a circle" initials rendering in `ProfileMenu`, `ProfilePage`, and `UserResultRow` (search/observer lists — `search_profiles`/`get_observers`/`get_observing` RPCs extended with the avatar columns). Not wired into the activity feed or "who rated this" panel, which show no identity avatar for anyone today and are backed by RPCs that would need their own migration — left as a follow-up.
- New `lib/tier.js` `isProTier()`/`isPremiumTier()` shared helper, introduced for the upload tier-gate; four pre-existing duplicate tier-check spots elsewhere were left alone (out of scope for this change).

**2026-09 content locale, watch providers, NSFW filtering, filmography controls, follow gating:**

- **Content language + title mode + region** — new `profile` columns (migration 032) and `features/preferences/PreferencesContext.jsx`. Worker: `tmdb/locale.js` `readLocale()`, `client.js` threads `language` through `buildUrl` (position kept stable for the edge cache key), `normalize.js` `pickTitle()`/`pickRegionalRelease()`. New `GET /api/content/config/locales`. Frontend `lib/api.js` appends `lang`/`region`/`native` to every content/search request; `useContent`/`useContentBatch` caches are locale-keyed.
- **Watch providers ("Where to watch")** — movie/show detail + batch append `watch/providers`; `normalize.js` `compactWatchProviders()`. New `GET /api/content/watch/regions` + `GET /api/content/watch/providers`. New `components/detail/WhereToWatch.jsx` panel on `MoviePage`/`ShowPage`; new "Available on your services" row on `/movies`/`/shows` (`useMediaBrowse.js`) and "Popular · On Your Services" on `/` (`useHomeData.js`), both via `/discover/:type?with_watch_providers=`. Settings gained region-chip + provider-grid pickers — **picking specific providers is Pro/Pro+/God only** (migration 034 `guard_profile_watch_providers_tier`; watch regions stay open to all tiers). JustWatch attribution throughout per TMDB's terms. No subtitle/audio-language availability data exists in TMDB's free API — not implementable.
- **NSFW filtering beyond `adult`** — new `worker/src/tmdb/nsfw.js` (curated keyword-id blocklist + narrow title regex + per-id allowlist). Popular/top-rated list kinds now route through `/discover/*` (`tmdb/discover.js`) instead of TMDB's `/movie/popular` etc., since those ignore `include_adult` and have no keyword filter. `nsfw` flag added alongside `adult` on every card/detail/search-result/person-credit payload; every frontend adult gate checks `adult || nsfw`.
- **Person filmography sort/filter** — `usePersonData.js` merges duplicate role/job rows per title (`features/person/lib/filmography.js` `mergeCredits`) and carries `date`/`popularity`/`voteAverage`/`voteCount`/`episodeCount` (previously dropped). `PersonPage.jsx` defaults to newest-first, adds Movies/Shows + department filters and a Newest/Oldest/Most popular/Highest rated/Title sort.
- **Follow gating** — `lib/followGate.js`: a movie already released (`status`/regional-effective date) or a show that's ended/canceled can no longer be newly followed (`FollowButton` `blockedLabel`, `MediaCard` `followBlockedLabel`, guards in `useMovieData`/`useShowData`/`useShowFollow`). Existing follows are unaffected — nothing in the calendar/follows read path filters by release/end state. `FollowsPage` gained lifecycle chips; the unused `ManageFollowsModal.jsx` (source of the lifted chip logic) was deleted.

**2026-06 rating & navigation system improvements:**

- **Half-heart display fix** (`HeartDisplay.jsx`): Replaced `Math.random()` UID generation with `useId()` hook to ensure stable clipPath IDs across React 18 concurrent renders. Removed dead `Heart` component from `RatingSidebar.jsx`.
  
- **Unreleased content gating** (`lib/released.js`, 4 detail pages, watchlist rows, catch-up): nothing that is not out can be rated or logged. A date that has arrived means out; no date means not out, unless TMDB calls the movie `Released` or the show has aired that far. `RatingSidebar` shows "Not yet released" and `WatchedPanel` "Not out yet"; a rating or watch already there can only be removed. This is checked in the browser only: the database stores no release dates.

- **TMDB rating fallback** (`RatingHistogram.jsx`): When community vote count < 10, if `tmdbVoteAvg` is provided, shows TMDB's average rating (formatted to 1 decimal place) instead of "Not enough ratings yet". Applied to `MoviePage` and `ShowPage` via `tmdb_vote_avg` column. Seasons & episodes omit this prop (no TMDB column available).

- **Episode navigation** (`EpisodePage.jsx`): Added prev/next episode buttons using `season.episode` array. Finds current episode by ID, sorts by `episode_number`, renders navigation links when siblings exist. Styled as two-column hover-lift cards with arrows.

- **Season navigation** (`SeasonPage.jsx`, `useSeasonData.js`): Extended `useSeasonData` hook to fetch sibling seasons via `season(id, name, season_number)` relation in the show select query. Exposes `seasons` state; `SeasonPage` computes prev/next and renders dual navigation cards matching episode style.

- **Media share captions** (`MediaShareModal.jsx`, `generateMediaShareCard.js`): Added optional caption field (max 100 chars) in the media share modal. Users can add a short thought above the poster in the generated card. Caption text wraps across multiple lines if longer. Debounced preview generation (300ms) to prevent flickering while typing. Canvas draws quoted caption centered above poster in `#a0a0cc` color at 28px font, with ellipsis fallback on extreme overflow.

- **Adult content.** `showAdult` boolean is derived from `profile.setting_display_adult_content` and passed as a prop — not stored in React context. Include it in any query that filters `adult` content.
