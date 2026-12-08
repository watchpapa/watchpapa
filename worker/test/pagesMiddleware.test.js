// The Pages Function lives in Frontend/, which has no test runner of its own.
import { readFileSync } from "node:fs";
import { describe, it, expect, vi, afterEach } from "vitest";
import { onRequest } from "../../Frontend/functions/_middleware.js";

const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36";

async function load(path, userAgent) {
  const fetchMeta = vi.fn(async () => new Response("", { status: 500 }));
  vi.stubGlobal("fetch", fetchMeta);
  const res = await onRequest({
    request: new Request(`https://watchpapa.tv${path}`, {
      headers: { accept: "text/html", "user-agent": userAgent },
    }),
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

  it.each([CHROME, "", "Mozilla/5.0 (compatible; ExaSearchBot/1.0)"])(
    "skips it for %j",
    async (ua) => {
      const { res, metaCalls } = await load("/movies/550", ua);
      expect(metaCalls).toBe(0);
      expect(res.status).toBe(200);
    },
  );

  it("still answers 404 for unknown routes", async () => {
    expect((await load("/no-such-page", CHROME)).res.status).toBe(404);
  });
});

// Contract: every route of the app (the path="..." of App.jsx) answers 200. The
// middleware keeps its own list, and a route missing there is served as a 404.
describe("Pages middleware status", () => {
  const app = readFileSync(
    new URL("../../Frontend/src/App.jsx", import.meta.url),
    "utf8",
  );
  const sample = { kind: "movies", username: "ada" };
  const routes = [...app.matchAll(/path="(\/[^"*]*)"/g)].map(([, path]) =>
    path.replace(/:(\w+)/g, (_, name) => sample[name] ?? "1"),
  );

  it.each(routes)("answers 200 for %s", async (path) => {
    expect((await load(path, CHROME)).res.status).toBe(200);
  });

  it.each(["/top/movies", "/top/shows"])(
    "gives crawlers the real tags of %s",
    async (path) => {
      expect((await load(path, "Googlebot")).metaCalls).toBe(1);
    },
  );
});

// Contract for the JSON-LD tags: whatever text TMDB sends, it stays data inside
// its own <script> tag. It cannot end the tag, and it reads back unchanged.
describe("Pages middleware JSON-LD", () => {
  // Node has no HTMLRewriter. This one only collects what is appended to <head>.
  class HeadRecorder {
    on(selector, handlers) {
      if (selector === "head") this.head = handlers;
      return this;
    }
    transform() {
      let appended = "";
      this.head.element({ append: (content) => (appended += content) });
      return new Response(appended);
    }
  }

  async function appendedToHead(jsonLd) {
    vi.stubGlobal("HTMLRewriter", HeadRecorder);
    vi.stubGlobal("fetch", async () => Response.json({ jsonLd: [jsonLd] }));
    const res = await onRequest({
      request: new Request("https://watchpapa.tv/movies/550", {
        headers: { accept: "text/html", "user-agent": "Googlebot" },
      }),
      next: async () => new Response("<html></html>"),
    });
    return res.text();
  }

  it.each(["</script><script>alert(1)</script>", "</SCRIPT >", "<!--<script>"])(
    "keeps %j inside the tag",
    async (name) => {
      const html = await appendedToHead({ name });
      const [, content] = html.match(/^<script [^>]*>(.*)<\/script>$/s);
      expect(content).not.toContain("<");
      expect(JSON.parse(content)).toEqual({ name });
    },
  );
});
