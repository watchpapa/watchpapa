# Releases

## v1.0

### 🚀 Watchpapa is officially LIVE — and we built a lot

We've been heads-down building something we actually wanted to use. Today, that something goes live. Here's what's waiting for you:

🎬 Track every movie & show you watch

Your watchlist, your way. Follow films, series, seasons — all in one place, finally organized.

🔍 Search that actually works

Type anything — movie, show, actor. Find it instantly. No more digging through streaming apps trying to remember where you saw that thing.

📅 Releases calendar

Never miss a drop again. Every upcoming movie and show, laid out in a calendar you can actually use.

👤 Your profile, your username

Claim your name before someone else does.

⭐ Early Adopter — lifetime Premium, FREE

The first 5,000 users get lifetime Premium at zero cost. No catch, no expiry. If you're signing up now, you're early — grab it.

💌 Refer friends, earn upgrades

Get your friends on board and both of you win. The referral system is live and stacked with rewards.

This is version one. We're shipping fast and this page will be the first place you hear about everything new.

We're just getting started. 🐾

---

## v1.1

### ⭐ Ratings, Profiles, Watchlists & more

A big update just landed. Here's everything that's new:

❤️ Rate anything

You can now rate movies, shows, seasons, and individual episodes on a 1–10 heart scale. Ratings live in the sidebar of every detail page — always visible, just hover and click. Half-heart precision, full-heart display.

Every detail page also shows a community rating histogram once 10 or more users have rated it — see the full spread of scores at a glance.

👤 User profiles

Every account now has a public profile at /u/username. Your profile shows:

A bio (set it in Edit Profile)

Up to 5 pinned favourite movies or shows

Your full ratings grid

Stats — distribution, top genres, decades, and monthly activity

Click the profile circle in the top-right to go to your profile. Hover it on desktop to open the menu without navigating away.

📊 Stats (tier-gated)

Your profile stats unlock in layers based on your plan:

Everyone: total ratings, average score, your personal rating distribution

Premium+: top genres by rating count

Pro+: decade breakdown and monthly rating activity

Locked stats show a blurred preview so you can see what's waiting for you.

📋 Watchlists

Organise what you want to watch into named lists. Free users get 1 list, Premium gets 3, and Pro gets 10. Add movies and shows from their detail pages via the bookmark button. Mark items watched or unwatched as you go.

All your lists are one click away at /watchlists — each list is a tab, no extra navigation needed.

📌 Follows page

A dedicated /follows page now shows everything you're following — shows and movies in separate tabs — with unfollow buttons in one place. The "Manage follows" button in the release calendar now links here instead of opening a modal.

If your subscription downgrades and you're over your follow limit, the release calendar is blocked until you trim your list.

📅 Calendar improvements

Today's releases are highlighted in amber so they stand out immediately

Multiple episodes from the same season on the same day collapse into a single "Season X" row

Hover to zoom — hovering a day on desktop magnifies it and its neighbouring columns, dock-style

More coming soon. This page is always the first place to hear about it.

---

## v1.3

### 👀 Observe people, activity feed & more

Social is here — follow what your friends watch without mixing it up with title follows on the release calendar. Here's everything new since v1.2:

👀 Observe (not the same as Follow)

You can now **observe** other watchpapa users — a one-way connection to see their activity and ratings. Movie and show **Follow** on the Releases Radar is unchanged; that's still for tracking upcoming releases.

From any profile:

Tap **Observe** to connect (or **Unobserve** to stop)

See observer and observing counts; open lists at /u/username/observers and /u/username/observing

**Block** removes the connection both ways and hides their profile and ratings from you

🔍 Find people — /users

Search by username or display name. Send observe requests, accept or decline incoming ones, and jump straight to profiles from results.

📬 Observe requests — /observe-requests

If someone has a **private account**, observing them sends a request they must approve. Manage pending incoming and outgoing requests on one page. Link also lives in your profile menu.

🔒 Private accounts

In Settings you can turn on **Private account**. When enabled:

Your ratings, stats, and observer/observing lists are hidden from everyone except users who observe you with an **accepted** connection

Your pinned favourites stay visible

Your ratings still count toward anonymous community histograms on detail pages — others see the aggregate, not your name

🔔 In-app notifications

A bell in the top bar shows unread count and a quick preview dropdown. Full history at /notifications. You'll get notified for new observe requests, accepts, and when someone you observe rates something.

📰 Activity feed — /feed

A timeline of ratings from people you observe — see what your circle watched and how they scored it, newest first.

⭐ Observed ratings on detail pages

On movie, show, season, and episode pages, the sidebar includes a foldable **Observed ratings** panel: scores from people you observe who rated that title. Collapse it to a count-only header when you just want the number.

🏠 Home hero banner

The home page opens with a rotating banner highlighting Ratings, Watchlists, the release Calendar, Follow, Discover, and more — a quick tour of what watchpapa does.

🧭 Cleaner top navigation

The navbar uses a roomier layout with icon shortcuts: Find People, Activity, your Watchlists, and Releases Radar — labels on hover so the bar stays uncluttered on smaller screens.

✏️ Updates editor (editors)

Posting site updates now opens a **full-page editor** with a tall writing area — no more cramped scroll inside a small modal.

📝 Small copy updates

Site metadata now says **people** instead of talent. Import and subscription help text is clearer about what each plan includes.

---

More coming soon. This page is always the first place to hear about it.

---

## v2.0

### 🌍 Live catalogue, your services, and a redesign (September–October 2026)

User-facing summary of what changed since v1.3. Technical detail for each item lives in [CONTEXT.md](../CONTEXT.md) under "Recent Fixes & Features".

🎞️ Always-current catalogue

Movies, shows, seasons, episodes and people are now read live from TMDB instead of from our own copy, so titles, dates and cast are never stale. The API moved from a self-hosted server to Cloudflare Workers.

🌐 Your language, region and streaming services

Pick a content language and region, choose whether titles show translated or in their original language, and see where a title streams ("Where to watch", JustWatch data). Pro and above can mark the services they use and get **My Services** (`/my-services`), plus "On Your Services" rows on the home page.

✨ Suggested for you

Recommendations built from your ratings and watched titles, blended with what is currently popular in your genres. Scrolls on indefinitely.

🎨 A redesign, top to bottom

New header and navigation (phone bottom tab bar, account menu), detail pages with a single "Your activity" panel, settings split into sections, profile banners, redesigned share cards, and a custom 404.

📚 Collections, certifications, rewatch diary

TMDB collections (`/collections`), age certifications with a per-country lookup (`/certifications`), a dated rewatch diary and rating history on every title, and profile avatars (a movie/show poster for everyone, an uploaded photo for Pro and above).

📥 Background import

Letterboxd and watchpapa CSV imports now run in the background — close the tab and it keeps going; progress shows in the header.

🔒 Safer sign-up and backups

New passwords are checked against known breaches (Have I Been Pwned, k-anonymity: only a 5-character hash prefix leaves your browser). The database is backed up nightly, encrypted, with 30-day retention.

🔞 Adult content controls

18+ content is opt-in, with NSFW filtering beyond TMDB's flag, poster blurring, and an optional hidden Adult tab.


---

## v3.0

### A new look, watch streaks and your activity (December 2026)

watchpapa has a new look: black and white, laid out like a film magazine, so the posters and stills carry the colour.

#### Find your way

- Home opens on one title, with what is coming soon beside it on a computer.
- Movies and Shows have a row for every genre.
- You can search collections, as well as titles and people.

#### Your profile

- Watch streaks: your profile shows how many days in a row you have been watching, and your longest run.
- Recent activity and watch statistics sit on your profile, next to your ratings.
- A new activity page lists every rating and watch day by day, with your streaks marked.
- The share card is new, in story and square shapes. Sharing a movie or show looks better too.

#### Fixed

- Every watchlist opens, not only the first one.
- Adult posters stay blurred in Coming soon, filmographies and the activity feed.
- Removing or replacing your profile photo now deletes the old file.

#### Deleting your account

We changed how this works, and our privacy policy with it. Your account still closes at once. 29 days later a daily job erases it, with your ratings, watch history, lists and log entries. Our encrypted backups expire up to 30 days after that. If you joined through an invite that earned a reward, we keep that record without anything that identifies you. Accounts deleted earlier are erased too.

---

## v3.0.1

### Coming soon shows only what is coming (December 2026)

- With a country set, old films returning to cinemas no longer appear in Coming soon under their original dates.
- A film that opened in a few cinemas and goes wide later shows the date it goes wide.

---

## v3.1

### Log seasons and episodes (December 2026)

- Season and episode pages now have **Log watch**.
- A show or a season can be logged from the day you started to the day you finished, or started now and finished later.
- Once every episode of a season is logged, the season shows as watched; once every season is, so does the show.
- Rating a season or an episode now logs just that, not the whole show.
- Watched something long ago? Choose **I don't remember when** to log it without a date.

- A show page counts the episodes you have watched, with a bar for the show and each season.
- Already seasons into a show? **Mark where you are up to** logs everything up to that episode at once.

### Top 100 (December 2026)

- New **Top 100** pages for movies and shows, under **More**.
- See how many you have watched, with your rating and watch date on each, and milestones at 25, 50, 75 and 100.
- Mark one with **Seen it**, or save it to a watchlist.
- Share your progress as a picture. Your own profile shows both counts.

---

## v3.2

### Notifications that know where you are (December 2026)

- The bell now tells you about **new episodes** of shows you watch, follow or have on a list, **movie releases** in cinemas and digitally, and titles **arriving on your streaming services**: included, free, with ads, to rent or to buy (Pro and above).
- Each one says where you stand: caught up, a couple of episodes behind, or how far back you are. Fall more than two episodes behind and you only hear about new seasons.
- They arrive together, each morning at 8:00 your time, grouped by day, with filters for episodes, movies, streaming and people.
- Mute any title from its notification, or switch a kind off under **Settings → Notifications**.
- Fixed: marking a show or season as watched while it is still airing no longer counts the episodes that come out later, and an announced season no longer stops a show from counting as watched.
- Fixed: when only one of your countries has a title, **Where to watch** now says which country it is showing.

---

## v3.3

### Continue watching (December 2026)

- The home page has **Continue watching**: a sideways row of up to 10 shows you were last watching, each with its next episode and how many are left.
- **Watched** logs that episode and moves on to the next, without opening the show.
- Given up on one? **Stopped watching** takes it off the list and stops its notifications, until you log an episode of it again.
- Seen everything and then more came out? The button of the show now reads **Watched** with the number of new episodes, and the **New episodes** page lists every such show.
- The **Continue watching** page lists every show you are part way through with your progress.
- Watched a pile in one go? **Watched up to…** logs everything up to that episode on the day you watched it.
- Fixed a black screen on pages opened from a tab that was left open while the site was updated.
- Fixed: a title that is not out yet, including one with no date, can no longer be rated or marked watched. If you did, you can still remove it.
- Questions such as "Stop watching?" now use the site's own dialog, not the browser's.

---

## v3.4

### Your account, your data (December 2026)

- Deleting your account now has its own page: what you will lose, in numbers, what happens when, and a copy to download first.
- To delete, you confirm it is you with your password or by signing in again, so being left signed in is no longer enough on its own.
- The CSV export holds everything you added: ratings, diary, watchlists, follows, favourites and your account details, not only movie ratings and watchlists.
