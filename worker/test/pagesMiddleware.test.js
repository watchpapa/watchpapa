// The Pages Function lives in Frontend/, which has no test runner of its own.
import { describe, it, expect, vi, afterEach } from "vitest";
import { onRequest } from "../../Frontend/functions/_middleware.js";

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36";

async function load(path, userAgent) {
  const fetchMeta = vi.fn(async () => new Response("", { status: 500 }));
  vi.stubGlobal("fetch", fetchMeta);
  const res = await onRequest({
    request: new Request(`https://watchpapa.tv${path}`, { headers: { accept: "text/html", "user-agent": userAgent } }),
    next: async () => new Response("<html></html>"),
  });
  return { res, metaCalls: fetchMeta.mock.calls.length };
}

afterEach(() => vi.unstubAllGlobals());

describe("Pages middleware meta lookup", () => {
  it.each([
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)",
    "facebookexternalhit/1.1 Facebot Twitterbot/1.0",
    "WhatsApp/2.23.20.0",
  ])("looks up meta for %s", async (ua) => {
    expect((await load("/movies/550", ua)).metaCalls).toBe(1);
  });

  it.each([CHROME, "", "Mozilla/5.0 (compatible; ExaSearchBot/1.0)"])("skips it for %j", async (ua) => {
    const { res, metaCalls } = await load("/movies/550", ua);
    expect(metaCalls).toBe(0);
    expect(res.status).toBe(200);
  });

  it("still answers 404 for unknown routes", async () => {
    expect((await load("/no-such-page", CHROME)).res.status).toBe(404);
  });
});
