import { publicCache } from "../../cacheHeaders.js";
import { OK } from "../../httpStatus.js";

const BROWSER_SECONDS = 60;

// A content answer: at the edge for its TMDB lifetime, briefly in the browser.
export const cached = (c, body, edgeSeconds) =>
  c.json(body, OK, publicCache(edgeSeconds, BROWSER_SECONDS));
