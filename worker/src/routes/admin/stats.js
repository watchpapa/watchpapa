import { Hono } from "hono";
import { withSql } from "../../db.js";
import { readPaging } from "../../paging.js";
import * as repo from "../../admin/statsRepo.js";

export const stats = new Hono();

const EARLY_ADOPTER_CAPACITY = 5000;

stats.get("/early-adopters", (c) =>
  withSql(c, async (sql) => {
    const count = await repo.countEarlyAdopters(sql);
    return c.json({
      count,
      capacity: EARLY_ADOPTER_CAPACITY,
      remaining: Math.max(0, EARLY_ADOPTER_CAPACITY - count),
      is_full: count >= EARLY_ADOPTER_CAPACITY,
    });
  }),
);

stats.get("/early-adopters/list", (c) => {
  const { page, limit, offset } = readPaging(c);
  return withSql(c, async (sql) => {
    const [list, [{ total }]] = await Promise.all([
      repo.listEarlyAdopters(sql, { limit, offset }),
      repo.countListedEarlyAdopters(sql),
    ]);
    return c.json({ list, total, page, limit });
  });
});

stats.get("/tiers", (c) =>
  withSql(c, async (sql) => {
    const rows = await repo.countPerTier(sql);
    const total = rows.reduce((sum, row) => sum + row.count, 0);
    const tiers = rows.map(({ tier, count }) => ({ tier, count }));
    return c.json({ tiers, total });
  }),
);

// What users have done; there is no catalogue to count any more.
stats.get("/catalog", (c) =>
  withSql(c, async (sql) => {
    const row = await repo.countActivity(sql);
    return c.json({
      activity: {
        profiles: row.profiles,
        ratings: row.ratings,
        watchlistItems: row.watchlist_items,
        watchlists: row.watchlists,
        followedMovies: row.followed_movies,
        followedShows: row.followed_shows,
        favourites: row.favourites,
      },
    });
  }),
);
