# watchpapa design

The look of the frontend since the redesign on the `redesign/hallmark` branch. The tokens live in
[Frontend/src/styles/globals.css](Frontend/src/styles/globals.css); this file says how to use them.

**State:** the navigation, home, movie, show, season, episode, person, Movies, Shows, People,
search, Top 100, collections, My Services, watchlists, follows, Releases Radar, profile, ratings and activity pages,
sign-in and sign-up, settings, edit profile, the activity feed, the admin pages, the footer pages,
notifications, the observe lists and requests, Find people, import, adult and the 404 page: every page is laid
out in this style.

## Idea

A film magazine in black and white. Posters and stills carry the colour; the interface does not
compete with them. The purple gradient logo is the only exception.

## Colour

- Page, surfaces, borders and text are greys with no hue. Use the tokens, never a hex value.
- `ink` (near white) with `on-ink` marks what is primary or selected: main buttons, active tabs,
  switches. There is no accent colour.
- `field` is the edge of form fields; it stays at 3:1 against the page.
- Red, amber and green appear only where they mean something (danger, warning, success). Plans and
  roles have no colour of their own.
- Share cards follow the same rules.

## Type

Schibsted Grotesk, self-hosted in `Frontend/src/assets/fonts/`. Sentence case everywhere: no
spaced capital labels. Headings are extrabold or black; text is regular.

## Layout

- A section starts with a 2px `ink` rule and its heading (`ContentPanel`). Rows inside are
  separated by 1px `border` lines.
- No boxes inside boxes, no glows, no glass blur, no hover lifts or poster zoom.
- Corners are nearly square (2 to 6px).
- Page width is capped at 1600px, 1920px on ultrawide screens.
- Facts sit side by side with space between them, never joined by dots.

## Patterns

- **Home lead:** a still of limited height with the title and actions on it. Beside it on desktop,
  Coming soon takes the same height and scrolls inside.
- **Title page:** wide still, poster and title over its lower edge, then three columns: your
  activity, the story with cast and crew, then where to watch and details.
- **Lists of titles or episodes:** ruled rows with the picture on the left, never a grid of boxes.
- **Page title:** large, on a 2px rule. A long page lists its sections under the title (`JumpIndex`).
- **Tabs:** text on a rule, the chosen one underlined.
- **Nothing to show yet:** offer something to open (popular titles, well-known franchises) rather
  than a lone icon in an empty page.
- **Continue watching:** a sideways strip like the poster rows, but of episode stills: under each the
  show and episode, a thin progress bar, and the one button that logs it. Its list pages are one column
  of ruled rows: the still, the same facts with the progress spelt out, then **Watched** and **Watched up to…**.
  **Stopped watching** always asks before it does anything, in the site's own dialog.
- **Questions:** never a browser popup. Ask with `useConfirm` (`ConfirmDialog`).
- **Adult posters:** every view that shows a poster follows the blur setting (`MediaCard`,
  `PosterThumb`).
- **Browse page** (Movies, Shows): title and genre index over a 2px rule, then the home lead for
  that kind, then rows. Do not label every card with a kind the page already says.
- **Ranked chart** (People): the first four large, the rest numbered ruled rows in columns.
- **Top 100:** the count set large over a bar marked at each milestone, then numbered ruled rows in two
  columns, each with your own record of the title under it. Its share card is the hundred places as a
  wall: the seen ones as posters, the rest as their numbers.
- **Calendar:** the month is the page title. The grid is ruled, today is marked on its date, and the
  followed titles stand beside it at the same height, scrolling inside. On phones, days are ruled
  rows with the date in the margin.
- **Profile:** the banner with the name set on the page, the counts and streak in a ruled strip,
  then favourites, recent activity and stats as sections. Empty favourite slots on your own profile
  lead to the editor.
- **Activity:** one row for each day with the date in the margin. A line beside the dates joins the
  days of a streak, with its length at the newest one. No boxes or headings that cut the list.
- **Activity feed:** the same day-by-day rows (`DayRow`), with who rated each title.
- **Footer pages:** the title on its rule, an index of the sections beside the text (`SectionNav`),
  each section under a 2px rule. Running text keeps a reading measure; rules and tables run the full
  column.
- **Admin:** the sections as a grouped text list (tabs on phones), figures and tables ruled, no cards.
- **People and notifications:** ruled rows at reading width, people two beside each other
  (`UserList`). Notifications are grouped under the day they arrived, filtered by text tabs, with the
  poster, a headline and one line about where you stand. An unread one is bold and marked "New". The
  bell shows the same list, compact.
- **Steps** (import): one thing at a time under the title: ruled choices, then ruled sections.
- **404:** the search on the title rule, then places to go as ruled rows. It requests no content,
  because crawlers hit it with every wrong address.
- **Share card:** posters are the colour; the name on a 2px rule, figures under ruled lines, logo and
  address at the foot. The dialog shows the preview beside the controls, stacked on phones.
- **Sign-in and sign-up:** a wall of posters beside the form (above it on phones); no card around the
  form.
- **Settings:** a text list of sections (`SectionNav`) beside ruled sections and rows.
- **Following:** a small square button on posters and list rows. Where following is not possible,
  say why in words instead of showing a disabled button.
- **Long lists:** seasons, episodes and Coming soon scroll inside their section (`ScrollBox`), with a
  fade while there is more below. Cast, crew and filmography show the first part and a "Show all"
  button.
