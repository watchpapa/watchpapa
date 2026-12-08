// Canvas share card of one profile: who, their favourites, how they rate.

import { cardFigures, posterLayout, ratingBars, tasteRows } from "../../lib/profileShareCard.js";
import {
  COLOR,
  LOGO_HEIGHT,
  drawCover,
  drawFooter,
  drawPoster,
  ellipsize,
  fitLines,
  font,
  loadFonts,
  loadImg,
  loadLogo,
} from "../../lib/shareCanvas.js";
import { tmdbImgProxied } from "../../lib/tmdbImage.js";
import { avatarUploadUrl } from "../../lib/avatarUrl.js";

export const FORMATS = {
  story: { width: 1080, height: 1920, margin: 72, avatar: 168, bioLines: 2, name: 76, gap: 40, hasTaste: true },
  square: { width: 1080, height: 1080, margin: 52, avatar: 112, bioLines: 1, name: 60, gap: 24, hasTaste: false },
};

const POSTER_GAP = 16;
const MIN_COLUMN_WIDTH = 760; // narrow posters must not squeeze the name and figures
const AVATAR_GAP = 32;
const RULE = 2;
const BIO = { weight: 400, size: 30, lineHeight: 40 };
const FIGURE = { weight: 900, size: 58, lineHeight: 64 };
const LABEL = { weight: 400, size: 28, lineHeight: 36 };
const TASTE = { weight: 700, size: 34 };
const TASTE_ROW = 76;
const TASTE_LABEL_WIDTH = 240;
const FIGURES_HEIGHT = 24 + FIGURE.lineHeight + LABEL.lineHeight;
const BLUR_SAMPLE = { width: 12, height: 18 };
// The ratings chart is drawn only where the favourites leave it room.
const CHART = { minHeight: 200, maxHeight: 560, barGap: 12, emptyBar: 4 };

const nameStyle = (format) => ({ weight: 900, size: format.name });

// Safari has no canvas filters, so an adult poster is blurred by drawing it
// through a picture of a few pixels.
function blurred(image) {
  const sample = new OffscreenCanvas(BLUR_SAMPLE.width, BLUR_SAMPLE.height);
  sample.getContext("2d").drawImage(image, 0, 0, sample.width, sample.height);
  return sample;
}

function avatarSource(profile) {
  if (profile.avatar_type === "upload") return avatarUploadUrl(profile.avatar_upload_path);
  if (profile.avatar_type === "poster") return tmdbImgProxied(profile.avatar_poster_path, "w185");
  return null;
}

function drawAvatar(ctx, image, initial, x, y, size) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = COLOR.empty;
  ctx.fillRect(x, y, size, size);
  if (image) drawCover(ctx, image, x, y, size, size);
  else {
    ctx.font = font({ weight: 900, size: size / 2 });
    ctx.fillStyle = COLOR.ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(initial, x + size / 2, y + size / 2);
  }
  ctx.restore();
}

// The picture, then the name and bio beside it, centred on it.
function drawHeader(ctx, data, format, x, y, width) {
  drawAvatar(ctx, data.avatarImg, data.username[0].toUpperCase(), x, y, format.avatar);

  const textX = x + format.avatar + AVATAR_GAP;
  const textWidth = width - format.avatar - AVATAR_GAP;
  ctx.font = font(BIO);
  const bioLines = data.bio ? fitLines(ctx, data.bio, textWidth, format.bioLines) : [];
  const height = format.name + bioLines.length * BIO.lineHeight;
  let top = y + (format.avatar - height) / 2;

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = font(nameStyle(format));
  ctx.fillStyle = COLOR.ink;
  ctx.fillText(ellipsize(ctx, data.username, textWidth), textX, top);
  top += format.name + 8;

  ctx.font = font(BIO);
  ctx.fillStyle = COLOR.muted;
  for (const line of bioLines) {
    ctx.fillText(line, textX, top);
    top += BIO.lineHeight;
  }
}

function drawRule(ctx, x, y, width, color, thickness = 1) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, thickness);
}

function drawChart(ctx, bars, x, y, width, height) {
  const barWidth = (width - CHART.barGap * (bars.length - 1)) / bars.length;
  const baseline = y + height - LABEL.lineHeight;
  ctx.font = font(LABEL);
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  bars.forEach(({ score, share }, index) => {
    const left = x + index * (barWidth + CHART.barGap);
    const barHeight = Math.max(CHART.emptyBar, share * (baseline - y - 8));
    ctx.fillStyle = share ? COLOR.ink : COLOR.rule;
    ctx.fillRect(left, baseline - 8 - barHeight, barWidth, barHeight);
    ctx.fillStyle = COLOR.muted;
    ctx.fillText(String(score), left + barWidth / 2, baseline);
  });
}

function drawFigures(ctx, figures, x, y, width) {
  drawRule(ctx, x, y, width, COLOR.rule);
  const column = width / figures.length;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  figures.forEach(({ value, label }, index) => {
    ctx.font = font(FIGURE);
    ctx.fillStyle = COLOR.ink;
    ctx.fillText(value, x + index * column, y + 24);
    ctx.font = font(LABEL);
    ctx.fillStyle = COLOR.muted;
    ctx.fillText(label, x + index * column, y + 24 + FIGURE.lineHeight);
  });
}

function drawTaste(ctx, rows, x, y, width) {
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  rows.forEach(({ label, value }, index) => {
    const top = y + index * TASTE_ROW;
    drawRule(ctx, x, top, width, COLOR.rule);
    ctx.font = font(LABEL);
    ctx.fillStyle = COLOR.muted;
    ctx.fillText(label, x, top + TASTE_ROW / 2);
    ctx.font = font(TASTE);
    ctx.fillStyle = COLOR.ink;
    ctx.fillText(ellipsize(ctx, value, width - TASTE_LABEL_WIDTH), x + TASTE_LABEL_WIDTH, top + TASTE_ROW / 2);
  });
}

function drawCard(ctx, data, format) {
  const { width, height, margin, gap } = format;
  const taste = format.hasTaste ? data.taste : [];
  const figuresHeight = data.figures.length ? gap + FIGURES_HEIGHT : 0;
  const tasteHeight = taste.length ? gap + taste.length * TASTE_ROW : 0;

  const bodyTop = margin + format.avatar + gap + RULE + gap;
  const footerTop = height - margin - LOGO_HEIGHT;
  const bodyHeight = footerTop - gap - bodyTop;

  // The favourites get whatever height the figures leave, and the text keeps to
  // their width.
  const posters = data.posters.length
    ? posterLayout({
        count: data.posters.length,
        format: data.formatName,
        maxWidth: width - margin * 2,
        maxHeight: bodyHeight - figuresHeight - tasteHeight,
        gap: POSTER_GAP,
      })
    : { width: 0, height: 0, slots: [] };
  const column = posters.width ? Math.max(posters.width, MIN_COLUMN_WIDTH) : width - margin * 2;
  const x = (width - column) / 2;

  const spare = bodyHeight - posters.height - figuresHeight - tasteHeight;
  const chartGap = posters.height ? gap : 0;
  const chartRoom = Math.min(CHART.maxHeight, spare - chartGap);
  const chartHeight = data.bars.length && chartRoom >= CHART.minHeight ? chartRoom : 0;
  const isBare = !posters.height && !data.figures.length;
  // With nothing but a name, the name takes the middle of the card.
  const headerTop = isBare ? (height - format.avatar) / 2 : margin;

  ctx.fillStyle = COLOR.page;
  ctx.fillRect(0, 0, width, height);
  drawHeader(ctx, data, format, x, headerTop, column);
  drawRule(ctx, x, headerTop + format.avatar + gap, column, COLOR.ink, RULE);

  let y = bodyTop + Math.max(0, (spare - (chartHeight ? chartHeight + chartGap : 0)) / 2);
  posters.slots.forEach((slot, index) => {
    drawPoster(ctx, data.posters[index], (width - posters.width) / 2 + slot.x, y + slot.y, slot.width, slot.height);
  });
  y += posters.height;

  if (chartHeight) {
    drawChart(ctx, data.bars, x, y + chartGap, column, chartHeight);
    y += chartGap + chartHeight;
  }
  if (data.figures.length) {
    drawFigures(ctx, data.figures, x, y + gap, column);
    y += figuresHeight;
  }
  if (taste.length) drawTaste(ctx, taste, x, y + gap, column);

  drawFooter(ctx, data.logoImg, `watchpapa.tv/u/${data.username}`, x, footerTop, column);
}

// favourites: [{ posterPath, nsfw }] in the order the user gave them.
export async function generateProfileShareCard({
  formatName,
  profile,
  favourites,
  basic,
  genreStats,
  decadeStats,
  blurNsfw,
  scale = 1,
}) {
  const format = FORMATS[formatName];
  const figures = cardFigures(basic);
  const taste = tasteRows(genreStats, decadeStats);
  const bars = ratingBars(basic?.histogram);
  const letters = [profile.username, profile.bio, ...[...figures, ...taste].flatMap((row) => [row.label, row.value])].join(" ");
  const source = avatarSource(profile);

  const [avatarImg, logoImg, posters] = await Promise.all([
    source ? loadImg(source) : null,
    loadLogo(),
    Promise.all(
      favourites.map(async ({ posterPath, nsfw }) => {
        const image = posterPath ? await loadImg(tmdbImgProxied(posterPath, "w500")) : null;
        return image && nsfw && blurNsfw ? blurred(image) : image;
      }),
    ),
    loadFonts([nameStyle(format), BIO, LABEL, TASTE], letters),
  ]);

  const canvas = new OffscreenCanvas(format.width * scale, format.height * scale);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.scale(scale, scale);
  drawCard(ctx, { formatName, username: profile.username, bio: profile.bio, avatarImg, logoImg, posters, figures, taste, bars }, format);
  return canvas.convertToBlob({ type: "image/png" });
}
