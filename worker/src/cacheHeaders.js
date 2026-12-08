// Cached at Cloudflare's edge for `edgeSeconds`, in the browser for less.
export const publicCache = (edgeSeconds, browserSeconds) => ({
  "Cache-Control": `public, s-maxage=${edgeSeconds}, max-age=${browserSeconds}`,
});
