// What the share cards draw with. Black and white like the site (design.md), so
// the posters are the colour.

export const COLOR = { page: "#0a0a0a", empty: "#1c1c1c", rule: "#2e2e2e", ink: "#f5f5f5", muted: "#a3a3a3" };

const FONT_FAMILY = "'Schibsted Grotesk', system-ui, sans-serif";
const POSTER_RADIUS = 8;
const LOGO_PATH = "/assets/banner.png";
const FOOTER = { weight: 400, size: 34 };

export const LOGO_HEIGHT = 40;

export const font = ({ weight, size }) => `${weight} ${size}px ${FONT_FAMILY}`;

// A missing picture is not an error: the card is drawn without it.
export function loadImg(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export const loadLogo = () => loadImg(LOGO_PATH);

// A canvas does not wait for web fonts, so ask for the weights and letters used.
export const loadFonts = (styles, letters) => Promise.all(styles.map((style) => document.fonts.load(font(style), letters)));

// Truncate with a trailing ellipsis.
export function ellipsize(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let shortened = text;
  while (shortened.length > 1 && ctx.measureText(`${shortened}…`).width > maxWidth) shortened = shortened.slice(0, -1);
  return `${shortened}…`;
}

// Greedy word wrap into at most `maxLines`; whatever does not fit ends in "…".
export function fitLines(ctx, text, maxWidth, maxLines) {
  const lines = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = lines[lines.length - 1];
    if (last && ctx.measureText(`${last} ${word}`).width <= maxWidth) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  if (lines.length > maxLines) lines.splice(maxLines - 1, lines.length, lines.slice(maxLines - 1).join(" "));
  return lines.map((line) => ellipsize(ctx, line, maxWidth));
}

// Fills the box with the picture, cropping what does not fit its shape.
export function drawCover(ctx, image, x, y, width, height) {
  const scale = Math.max(width / image.width, height / image.height);
  const drawnWidth = image.width * scale;
  const drawnHeight = image.height * scale;
  ctx.drawImage(image, x + (width - drawnWidth) / 2, y + (height - drawnHeight) / 2, drawnWidth, drawnHeight);
}

export function drawPoster(ctx, image, x, y, width, height, radius = POSTER_RADIUS) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.clip();
  ctx.fillStyle = COLOR.empty;
  ctx.fillRect(x, y, width, height);
  if (image) drawCover(ctx, image, x, y, width, height);
  ctx.restore();
}

// The logo on the left, an address on the right.
export function drawFooter(ctx, logo, address, x, y, width) {
  const logoWidth = logo ? logo.naturalWidth * (LOGO_HEIGHT / logo.naturalHeight) : 0;
  if (logo) ctx.drawImage(logo, x, y, logoWidth, LOGO_HEIGHT);
  ctx.font = font(FOOTER);
  ctx.fillStyle = COLOR.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText(ellipsize(ctx, address, width - logoWidth - LOGO_HEIGHT), x + width, y + LOGO_HEIGHT / 2);
}
