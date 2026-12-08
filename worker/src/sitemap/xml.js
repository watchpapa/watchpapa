// The sitemap format (sitemaps.org).

const NAMESPACE = "http://www.sitemaps.org/schemas/sitemap/0.9";
const DECLARATION = `<?xml version="1.0" encoding="UTF-8"?>`;

const document = (root, lines) =>
  [DECLARATION, `<${root} xmlns="${NAMESPACE}">`, ...lines, `</${root}>`].join(
    "\n",
  );

export function urlEntry({ loc, changefreq, priority, lastmod }) {
  const lastmodTag = lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : "";
  return `  <url>\n    <loc>${loc}</loc>${lastmodTag}\n    <changefreq>${changefreq}</changefreq>\n    <priority>${priority}</priority>\n  </url>`;
}

export const urlset = (entries) => document("urlset", entries);

export function sitemapIndex(sitemaps) {
  const entry = ({ loc, lastmod }) => {
    const lastmodTag = lastmod ? `<lastmod>${lastmod}</lastmod>` : "";
    return `  <sitemap><loc>${loc}</loc>${lastmodTag}</sitemap>`;
  };
  return document("sitemapindex", sitemaps.map(entry));
}
