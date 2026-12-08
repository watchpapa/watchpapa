import { Hono } from "hono";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { config } from "./env.js";
import { TmdbError } from "./tmdb/client.js";
import { globalRateLimit, mutationRateLimit } from "./ratelimit.js";
import { content } from "./routes/content.js";
import { meta } from "./routes/meta.js";
import { imageProxy, posters } from "./routes/images.js";
import { search } from "./routes/search.js";
import { sitemap } from "./routes/sitemap.js";
import { createReferralRoutes } from "./routes/referral.js";
import { rewards } from "./routes/rewards.js";
import { createInsightsRoutes } from "./routes/insights.js";
import { requireAuth } from "./auth.js";
import { loadStreaksFromDatabase } from "./insights/loadStreaks.js";
import { useReferralCodeFromDatabase } from "./referral/useCode.js";
import { auditLog } from "./audit.js";
import { announcements } from "./routes/announcements.js";
import { importRoutes } from "./routes/import.js";
import { admin } from "./routes/admin/index.js";
import { runImportTick } from "./cron.js";
import { NOTIFY_CRON, runNotifyTick } from "./notify/tick.js";
import { runMonitors, shouldRunMonitors } from "./monitors.js";
import { BAD_GATEWAY, INTERNAL_SERVER_ERROR, NOT_FOUND } from "./httpStatus.js";

const PREFLIGHT_CACHE_SECONDS = 86_400;

const app = new Hono();

app.use("*", secureHeaders());

app.use("*", (c, next) => {
  const { allowedOrigins } = config(c.env);
  return cors({
    origin: (origin) =>
      origin && allowedOrigins.includes(origin) ? origin : "",
    allowMethods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    exposeHeaders: ["Content-Disposition"],
    maxAge: PREFLIGHT_CACHE_SECONDS,
  })(c, next);
});

app.use("*", globalRateLimit);

app.get("/health", (c) => c.json({ status: "ok" }));

// Public content (TMDB-backed, edge-cached)
app.route("/api/content", content);
app.route("/api/meta", meta);
app.route("/api/search", search);
app.route("/api/posters", posters);
app.route("/api/image-proxy", imageProxy);
app.route("/", sitemap); // /sitemap*.xml

// User data (Hyperdrive → Supabase)
app.route(
  "/api/referral",
  createReferralRoutes({
    auth: requireAuth,
    rateLimit: mutationRateLimit,
    audit: auditLog("referral", ["code"]),
    useCode: useReferralCodeFromDatabase,
  }),
);
app.route("/api/rewards", rewards);
app.route(
  "/api/insights",
  createInsightsRoutes({
    auth: requireAuth,
    loadStreaks: loadStreaksFromDatabase,
  }),
);
app.route("/api/announcements", announcements);
app.route("/api/import", importRoutes);
app.route("/api/admin", admin);

app.notFound((c) => c.json({ error: "Not found" }, NOT_FOUND));

app.onError((err, c) => {
  if (err instanceof TmdbError) {
    const status = err.status === NOT_FOUND ? NOT_FOUND : BAD_GATEWAY;
    return c.json({ error: err.message }, status);
  }
  console.error("[ERROR]", err?.stack ?? err?.message ?? err);
  return c.json({ error: "Internal server error" }, INTERNAL_SERVER_ERROR);
});

export default {
  fetch: app.fetch,
  // Advances background import jobs (worker/src/cron.js), several chunks per
  // job per tick. The notification job has a trigger of its own (notify/tick.js).
  scheduled: (event, env, ctx) => {
    if (event.cron === NOTIFY_CRON) {
      ctx.waitUntil(runNotifyTick(env, event.scheduledTime));
      return;
    }
    ctx.waitUntil(runImportTick(env));
    // Discord alert monitors, every 10th minute (src/monitors.js).
    if (shouldRunMonitors(event.scheduledTime)) {
      ctx.waitUntil(runMonitors(env, event.scheduledTime));
    }
  },
};
