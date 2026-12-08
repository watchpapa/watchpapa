// Canvas share card of one Top 100 list: how many are seen and which ones, as a
// wall of posters in rank order with the unseen places left numbered.

import { COLOR, LOGO_HEIGHT, drawFooter, drawPoster, ellipsize, font, loadFonts, loadImg, loadLogo } from "../../lib/shareCanvas.js";
import { posterGrid } from "../../lib/topList.js";
import { tmdbImgProxied } from "../../lib/tmdbImage.js";

const FORMATS = {
  story: { width: 1080, height: 1920, marginX: 100, marginY: 68, columns: 10, gap: 8, count: 220, rank: 28 },
  square: { width: 1080, height: 1080, marginX: 52, marginY: 48, columns: 20, gap: 4, count: 380, rank: 18 },
};

const TITLE = { weight: 900, size: 76 };
const TITLE_HEIGHT = 84;
const NAME = { weight: 400, size: 34 };
const NAME_HEIGHT = 48;
const OF = { weight: 700, size: 48 };
const OF_GAP = 24;
const RULE = 2;
const RULE_GAP = 24;
const POSTER_RADIUS = 4;

function drawHeader(ctx, data, format, x, width) {
  let y = format.marginY;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = font(TITLE);
  ctx.fillStyle = COLOR.ink;
  ctx.fillText(data.heading, x, y);
  y += TITLE_HEIGHT;

  ctx.font = font(NAME);
  ctx.fillStyle = COLOR.muted;
  ctx.fillText(ellipsize(ctx, `${data.username} has seen`, width), x, y);
  y += NAME_HEIGHT;

  const baseline = y + format.count * 0.85;
  ctx.textBaseline = "alphabetic";
  ctx.font = font({ weight: 900, size: format.count });
  ctx.fillStyle = COLOR.ink;
  ctx.fillText(String(data.seen), x, baseline);
  const countWidth = ctx.measureText(String(data.seen)).width;
  ctx.font = font(OF);
  ctx.fillStyle = COLOR.muted;
  ctx.fillText(`of ${data.places.length}`, x + countWidth + OF_GAP, baseline);

  const ruleY = y + format.count + RULE_GAP;
  ctx.fillStyle = COLOR.ink;
  ctx.fillRect(x, ruleY, width, RULE);
  return ruleY + RULE + RULE_GAP;
}

function drawPlace(ctx, { rank, image, isSeen }, cell, x, y, format) {
  const left = x + cell.x;
  const top = y + cell.y;
  // A seen title whose picture is missing stays an empty box, not a number.
  drawPoster(ctx, image, left, top, cell.width, cell.height, POSTER_RADIUS);
  if (isSeen) return;
  ctx.font = font({ weight: 700, size: format.rank });
  ctx.fillStyle = COLOR.muted;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(rank), left + cell.width / 2, top + cell.height / 2);
}

function drawCard(ctx, data, format) {
  const { width, height, marginX, marginY, columns, gap } = format;
  const column = width - marginX * 2;

  ctx.fillStyle = COLOR.page;
  ctx.fillRect(0, 0, width, height);
  const gridTop = drawHeader(ctx, data, format, marginX, column);
  const { cells } = posterGrid(data.places.length, columns, column, gap);
  data.places.forEach((place, index) => drawPlace(ctx, place, cells[index], marginX, gridTop, format));
  drawFooter(ctx, data.logoImg, data.address, marginX, height - marginY - LOGO_HEIGHT, column);
}

export async function generateTopShareCard({ formatName, scale = 1, heading, address, username, entries }) {
  const format = FORMATS[formatName];
  const letters = `${heading} ${username} has seen of 0123456789 ${address}`;

  const [logoImg, places] = await Promise.all([
    loadLogo(),
    Promise.all(
      entries.map(async ({ rank, isSeen, title }) => ({
        rank,
        isSeen,
        image: isSeen && title.poster_path ? await loadImg(tmdbImgProxied(title.poster_path, "w154")) : null,
      })),
    ),
    loadFonts([TITLE, NAME, OF], letters),
  ]);
  const seen = places.filter((place) => place.isSeen).length;

  const canvas = new OffscreenCanvas(format.width * scale, format.height * scale);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.scale(scale, scale);
  drawCard(ctx, { heading, address, username, seen, places, logoImg }, format);
  return canvas.convertToBlob({ type: "image/png" });
}
