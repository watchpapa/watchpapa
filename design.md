# watchpapa design

The look of the frontend since the redesign on the `redesign/hallmark` branch. The tokens live in
[Frontend/src/styles/globals.css](Frontend/src/styles/globals.css); this file says how to use them.

**State:** the navigation, home, movie page and show page are laid out in this style. The other
pages have the new colours and font but their old layouts.

## Idea

A film magazine in black and white. Posters and stills carry the colour; the interface does not
compete with them. The purple gradient logo is the only exception.

## Colour

- Page, surfaces, borders and text are greys with no hue. Use the tokens, never a hex value.
- `ink` (near white) with `on-ink` marks what is primary or selected: main buttons, active tabs,
  switches. There is no accent colour.
- `field` is the edge of form fields; it stays at 3:1 against the page.
- Red, amber and green appear only where they mean something (danger, warning, success).
- Share-card images keep their own colours: they are pictures, not interface.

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
- **Following:** a small square button on posters and list rows. Where following is not possible,
  say why in words instead of showing a disabled button.
- **Long lists:** show the first part and a "Show all" button (cast, crew, seasons). A list beside
  another column scrolls instead, so the two columns stay level.
