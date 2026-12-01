// Counting agent reads of the machine-facing addresses: which address groups count, and the coarse agent label.
import "./setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

const { agentFamily, readerChannel } = await import("../apps/api/src/usage.ts");

test("only successful GETs of machine-facing addresses are counted, grouped without identifiers", () => {
  assert.equal(readerChannel("GET", "/llms.txt", 200), "llms.txt");
  assert.equal(readerChannel("GET", "/openapi-v1.json", 304), "openapi");
  assert.equal(readerChannel("GET", "/feed.xml", 200), "feed/selected");
  assert.equal(readerChannel("GET", "/feed/full.xml", 200), "feed/full");
  assert.equal(readerChannel("GET", "/feed/all.xml", 200), "feed/all");
  assert.equal(readerChannel("GET", "/feed/category/products.xml", 200), "feed/category");
  assert.equal(readerChannel("GET", "/feed/full/category/products.xml", 200), "feed/category-full");
  assert.equal(readerChannel("GET", "/api/v1/items", 200), "api/items");
  assert.equal(readerChannel("GET", "/api/v1/stories/0884bfc0-ecc9-42e8-93d7-6ffb5c1f10b1", 200), "api/stories");
  assert.equal(readerChannel("GET", "/api/v1/selected/changes", 200), "api/selected");
  for (const [method, path, status] of [
    ["GET", "/all", 200], ["GET", "/items/abc", 200], ["GET", "/api/mcp", 200], ["POST", "/api/v1/items", 200],
    ["GET", "/api/v1/items", 404], ["GET", "/api/v1/items", 500], ["GET", "/api/v1/admin", 200], ["GET", "/api/health", 200],
  ] as const) assert.equal(readerChannel(method, path, status), null, `${method} ${path} ${status}`);
});

test("the agent label comes from a fixed list and never echoes the User-Agent", () => {
  assert.equal(agentFamily("Mozilla/5.0 (compatible; Claude-User/1.0; +Claude-User@anthropic.com)"), "Claude-User");
  assert.equal(agentFamily("Mozilla/5.0 (compatible; Claude-SearchBot/1.0)"), "Claude-SearchBot");
  assert.equal(agentFamily("Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0"), "ChatGPT-User");
  assert.equal(agentFamily("Mozilla/5.0 (compatible; PerplexityBot/1.0)"), "PerplexityBot");
  assert.equal(agentFamily("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"), "Googlebot");
  assert.equal(agentFamily("python-requests/2.32"), "script");
  assert.equal(agentFamily("curl/8.7.1"), "script");
  assert.equal(agentFamily("Feedly/1.0 (+http://www.feedly.com/fetcher.html)"), "other-bot");
  assert.equal(agentFamily("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15"), "browser");
  assert.equal(agentFamily("SomethingPrivate/2 user=marcus"), "other");
  assert.equal(agentFamily(undefined), "none");
});
