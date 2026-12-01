// Aggregate counting of agent reads in the site's self-hosted Umami. An MCP tool call sends one event naming
// only the tool. A successful read of a machine-facing address (public API, feeds, llms.txt, OpenAPI) sends one
// event naming the address group and the reader's agent family, taken from a fixed list of known crawler and
// assistant names ("browser", "script" or "other" otherwise). No client address, other header, argument,
// identifier or query text is sent. Fire and forget: it never delays or fails an answer, and a collector that
// is down or slow is simply not counted.
import { config } from "@aihot/backend/config";

const HOSTNAME = "mcp.additiveos.com";
// Umami drops requests whose User-Agent looks like a bot (the isbot list names "radar", "server" and bare
// product tokens); this one names the product and is accepted.
const USER_AGENT = "Mozilla/5.0 (X11; Linux x86_64) AdditiveOS-MCP/1.0";

export interface UsageCounterOptions {
  websiteId: string | null;
  url: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

export type UsageCounter = (name: string, path?: string, data?: Record<string, string>) => void;

export function createUsageCounter(options: UsageCounterOptions): UsageCounter {
  const { websiteId, url, timeoutMs = 2000, fetch: send = fetch } = options;
  if (!websiteId) return () => {};
  return (name, path = `/mcp/${name}`, data) => {
    try {
      const body = JSON.stringify({ type: "event", payload: { website: websiteId, hostname: HOSTNAME, url: path, name, ...(data ? { data } : {}) } });
      send(url, { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": USER_AGENT }, body, signal: AbortSignal.timeout(timeoutMs) })
        .then((res) => res.body?.cancel())
        .catch(() => {});
    } catch {
      // Counting is best effort.
    }
  };
}

// Most specific names first: "Claude-SearchBot" must not match as "ClaudeBot", and so on.
const AGENT_FAMILIES = [
  "Claude-User", "Claude-SearchBot", "ClaudeBot", "ChatGPT-User", "OAI-SearchBot", "GPTBot",
  "Perplexity-User", "PerplexityBot", "MistralAI-User", "DuckAssistBot", "Google-CloudVertexBot",
  "Googlebot", "bingbot", "Applebot", "meta-externalagent", "Bytespider", "CCBot", "YandexBot",
];

/** A coarse reader label from a fixed list, never the User-Agent itself. */
export function agentFamily(userAgent: string | undefined): string {
  const ua = (userAgent ?? "").toLowerCase();
  if (!ua) return "none";
  const known = AGENT_FAMILIES.find((name) => ua.includes(name.toLowerCase()));
  if (known) return known;
  if (/curl|wget|python|node|axios|go-http|java\/|okhttp|httpx|aiohttp|undici|deno|bun\//.test(ua)) return "script";
  if (/bot|crawl|spider|fetch|feed|rss|reader/.test(ua)) return "other-bot";
  if (ua.startsWith("mozilla/")) return "browser";
  return "other";
}

const API_GROUPS = new Set(["items", "hot-topics", "stories", "dailies", "selected"]);

/** The counted address group for a successful machine-facing read, or null for anything else. */
export function readerChannel(method: string, path: string, status: number): string | null {
  if (method !== "GET" || (status !== 200 && status !== 304)) return null;
  if (path === "/llms.txt") return "llms.txt";
  if (path === "/openapi-v1.json") return "openapi";
  if (path === "/feed.xml") return "feed/selected";
  const feed = /^\/feed\/(full\/category|full|all|daily|category)(?:\.xml|\/)/.exec(path);
  if (feed) return `feed/${feed[1]!.replace("full/category", "category-full")}`;
  const api = /^\/api\/v1\/([a-z-]+)/.exec(path);
  if (api && API_GROUPS.has(api[1]!)) return `api/${api[1]}`;
  return null;
}

/** The server's counter, set up from the environment (off unless ANALYTICS_MCP_WEBSITE_ID is set). */
export const countToolCall = createUsageCounter({ websiteId: config.analyticsMcpWebsiteId, url: config.analyticsUrl });

/** Counts one successful agent-facing read: the address group and the agent family, nothing else. */
export function countReaderRequest(method: string, path: string, status: number, userAgent: string | undefined): void {
  const channel = readerChannel(method, path, status);
  if (channel) countToolCall(channel, `/${channel}`, { agent: agentFamily(userAgent) });
}
