// Bumped when a static page changes in a way that matters; these pages have no
// modification date of their own.
export const STATIC_LASTMOD = "2026-12-08";

const page = (path, changefreq, priority) => ({ path, changefreq, priority });

export const STATIC_URLS = [
  page("/", "daily", "1.0"),
  page("/movies", "daily", "0.8"),
  page("/shows", "daily", "0.8"),
  page("/people", "daily", "0.7"),
  page("/top/movies", "daily", "0.7"),
  page("/top/shows", "daily", "0.7"),
  page("/calendar", "daily", "0.7"),
  page("/updates", "weekly", "0.6"),
  page("/about", "monthly", "0.5"),
  page("/help", "monthly", "0.5"),
  page("/subscription", "monthly", "0.5"),
  page("/certifications", "monthly", "0.4"),
  page("/contact", "monthly", "0.4"),
  page("/terms", "monthly", "0.3"),
  page("/privacy", "monthly", "0.3"),
];
