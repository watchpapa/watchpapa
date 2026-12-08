// Canvas share card for one movie or show, story format (9:16): the poster,
// uncropped, with the title and the sharer's rating set under its left edge.
// Black and white like the site (design.md), so the poster is the colour.

const CARD = { width: 1080, height: 1920 };
const MARGIN = 72;
const MAX_POSTER_HEIGHT = 1404; // a 2:3 poster as wide as the margins allow
const POSTER_RADIUS = 8;
const LOGO_HEIGHT = 40;
const BLOCK_GAP = 48;
const ROW_GAP = 28;
const TITLE = { weight: 900, size: 76, lineHeight: 82, maxLines: 2 };
const FACTS = { weight: 400, size: 34, lineHeight: 44 };
const CAPTION = { weight: 400, size: 40, lineHeight: 52, maxLines: 3 };
const HEART_SIZE = 52;
const HEART_GAP = 10;
const HEART_COUNT = 5;
const HEART_PATH = "M8 14.7C3.8 11.2 1 8.8 1 6.1 1 4 2.7 2.4 4.8 2.4c1.1 0 2.2.5 3.2 1.8C9 2.9 10.1 2.4 11.2 2.4 13.3 2.4 15 4 15 6.1c0 2.7-2.8 5.1-7 8.6z";
const COLOR = { page: "#0a0a0a", empty: "#1c1c1c", ink: "#f5f5f5", muted: "#a3a3a3" };
const FONT_FAMILY = "'Schibsted Grotesk', system-ui, sans-serif";

const font = ({ weight, size }) => `${weight} ${size}px ${FONT_FAMILY}`;

function loadImg(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// Truncate with a trailing ellipsis.
function ellipsize(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let shortened = text;
  while (shortened.length > 1 && ctx.measureText(`${shortened}…`).width > maxWidth) shortened = shortened.slice(0, -1);
  return `${shortened}…`;
}

// Greedy word wrap into at most `maxLines`; whatever does not fit ends in "…".
function fitLines(ctx, text, maxWidth, maxLines) {
  const lines = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = lines[lines.length - 1];
    if (last && ctx.measureText(`${last} ${word}`).width <= maxWidth) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  if (lines.length > maxLines) lines.splice(maxLines - 1, lines.length, lines.slice(maxLines - 1).join(" "));
  return lines.map((line) => ellipsize(ctx, line, maxWidth));
}

function factsFor({ mediaType, year, genres }) {
  const facts = [mediaType === "show" ? "Show" : "Movie"];
  if (year) facts.push(String(year));
  if (genres.length) facts.push(genres.slice(0, 2).join(", "));
  return facts.join("   ");
}

// The text is measured before anything is drawn, because the poster gets
// whatever height is left over.
function measureText(ctx, data, textWidth) {
  ctx.font = font(TITLE);
  const titleLines = fitLines(ctx, data.title, textWidth, TITLE.maxLines);
  ctx.font = font(CAPTION);
  const captionLines = data.caption ? fitLines(ctx, `“${data.caption}”`, textWidth, CAPTION.maxLines) : [];

  let height = titleLines.length * TITLE.lineHeight + ROW_GAP / 2 + FACTS.lineHeight;
  if (data.userRating != null) height += ROW_GAP + HEART_SIZE;
  if (captionLines.length) height += ROW_GAP + captionLines.length * CAPTION.lineHeight;
  return { titleLines, captionLines, height };
}

function drawPoster(ctx, image, x, y, width, height) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, POSTER_RADIUS);
  ctx.clip();
  ctx.fillStyle = COLOR.empty;
  ctx.fillRect(x, y, width, height);
  if (image) {
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const drawnWidth = image.naturalWidth * scale;
    const drawnHeight = image.naturalHeight * scale;
    ctx.drawImage(image, x + (width - drawnWidth) / 2, y + (height - drawnHeight) / 2, drawnWidth, drawnHeight);
  }
  ctx.restore();
}

// `rating` is out of 10, so one heart is two points and a half heart is one.
function drawHearts(ctx, rating, x, y) {
  const heart = new Path2D(HEART_PATH);
  for (let index = 0; index < HEART_COUNT; index++) {
    const points = rating - index * 2;
    ctx.save();
    ctx.translate(x + index * (HEART_SIZE + HEART_GAP), y);
    ctx.scale(HEART_SIZE / 16, HEART_SIZE / 16);
    ctx.strokeStyle = points > 0 ? COLOR.ink : COLOR.muted;
    ctx.lineWidth = 1;
    ctx.stroke(heart);
    if (points > 0) {
      if (points < 2) {
        ctx.beginPath();
        ctx.rect(0, 0, 8, 16);
        ctx.clip();
      }
      ctx.fillStyle = COLOR.ink;
      ctx.fill(heart);
    }
    ctx.restore();
  }
}

function drawText(ctx, data, text, x, top, width) {
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  let y = top;

  ctx.font = font(TITLE);
  ctx.fillStyle = COLOR.ink;
  for (const line of text.titleLines) {
    ctx.fillText(line, x, y);
    y += TITLE.lineHeight;
  }
  y += ROW_GAP / 2;

  ctx.font = font(FACTS);
  ctx.fillStyle = COLOR.muted;
  ctx.fillText(ellipsize(ctx, factsFor(data), width), x, y);
  y += FACTS.lineHeight;

  if (data.userRating != null) {
    y += ROW_GAP;
    drawHearts(ctx, data.userRating, x, y);
    const heartsWidth = HEART_COUNT * (HEART_SIZE + HEART_GAP);
    ctx.font = font(FACTS);
    ctx.fillStyle = COLOR.ink;
    ctx.textBaseline = "middle";
    const label = `${data.userRating}/10 by @${data.username}`;
    ctx.fillText(ellipsize(ctx, label, width - heartsWidth - ROW_GAP), x + heartsWidth + ROW_GAP / 2, y + HEART_SIZE / 2);
    ctx.textBaseline = "top";
    y += HEART_SIZE;
  }

  if (text.captionLines.length) {
    y += ROW_GAP;
    ctx.font = font(CAPTION);
    ctx.fillStyle = COLOR.ink;
    for (const line of text.captionLines) {
      ctx.fillText(line, x, y);
      y += CAPTION.lineHeight;
    }
  }
}

function drawFooter(ctx, logo, x, y, width) {
  if (logo) ctx.drawImage(logo, x, y, logo.naturalWidth * (LOGO_HEIGHT / logo.naturalHeight), LOGO_HEIGHT);
  ctx.font = font(FACTS);
  ctx.fillStyle = COLOR.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText("watchpapa.tv", x + width, y + LOGO_HEIGHT / 2);
}

function drawCard(ctx, data) {
  ctx.fillStyle = COLOR.page;
  ctx.fillRect(0, 0, CARD.width, CARD.height);

  const fixedHeight = MARGIN * 2 + BLOCK_GAP * 2 + LOGO_HEIGHT;
  // The text is as wide as the poster, and the poster's height depends on the
  // text: measure at the widest first, then again at the real width.
  const widest = measureText(ctx, data, CARD.width - MARGIN * 2);
  const estimate = Math.min(MAX_POSTER_HEIGHT, CARD.height - fixedHeight - widest.height);
  const text = measureText(ctx, data, Math.round((estimate * 2) / 3));
  const posterHeight = Math.min(MAX_POSTER_HEIGHT, CARD.height - fixedHeight - text.height);
  const posterWidth = Math.round((posterHeight * 2) / 3);
  const x = Math.round((CARD.width - posterWidth) / 2);
  const spare = CARD.height - fixedHeight - text.height - posterHeight;
  const posterTop = MARGIN + spare / 2;
  const textTop = posterTop + posterHeight + BLOCK_GAP;

  drawPoster(ctx, data.posterImg, x, posterTop, posterWidth, posterHeight);
  drawText(ctx, data, text, x, textTop, posterWidth);
  drawFooter(ctx, data.logoImg, x, textTop + text.height + BLOCK_GAP, posterWidth);
}

export async function generateMediaShareCard(mediaData, scale = 1, caption = "") {
  const canvas = new OffscreenCanvas(CARD.width * scale, CARD.height * scale);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.scale(scale, scale);

  // A canvas does not wait for web fonts, so ask for the weights and letters used.
  const letters = `${mediaData.title} ${caption} ${(mediaData.genres || []).join(" ")}`;
  const [posterImg, logoImg] = await Promise.all([
    mediaData.posterPath ? loadImg(`https://image.tmdb.org/t/p/w780${mediaData.posterPath}`) : null,
    loadImg("/assets/banner.png"),
    ...[TITLE, FACTS].map((style) => document.fonts.load(font(style), letters)),
  ]);

  drawCard(ctx, {
    title: mediaData.title,
    posterImg,
    logoImg,
    userRating: mediaData.userRating || null,
    username: mediaData.username || "user",
    year: mediaData.releaseYear,
    mediaType: mediaData.mediaType ?? (mediaData.type === "show" ? "show" : "movie"),
    genres: mediaData.genres || [],
    caption: caption.trim(),
  });
  return canvas.convertToBlob({ type: "image/png" });
}
