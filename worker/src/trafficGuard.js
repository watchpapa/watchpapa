// Pure helpers for the crawler-flood alert (see CONTEXT.md, ShapBot/ExaSearchBot
// incidents): pick User-Agents over the threshold from zone-analytics groups and
// word the Discord message. The runner lives in src/monitors.js.

// The monitors run every MONITOR_INTERVAL_MINUTES and look back
// ALERT_WINDOW_MINUTES.
export const MONITOR_INTERVAL_MINUTES = 10;
export const ALERT_WINDOW_MINUTES = 15;

const MAX_AGENT_LENGTH_IN_ALERT = 120;

export function shouldRunGuard(scheduledTime) {
  return (
    new Date(scheduledTime).getUTCMinutes() % MONITOR_INTERVAL_MINUTES === 0
  );
}

export function findNoisyAgents(groups, threshold) {
  return (groups ?? [])
    .map((g) => ({ ua: g.dimensions?.userAgent ?? "", count: g.count ?? 0 }))
    .filter((g) => g.count >= threshold)
    .sort((a, b) => b.count - a.count);
}

// The UA is chosen by the client and ends up in a rule that gets pasted into the
// dashboard, so quotes and backslashes must not be able to close the string.
const quote = (value) => `"${value.replace(/[\\"]/g, "\\$&")}"`;

// A rule that is safe to paste. Only a self-declared bot token is matched as a
// substring; anything else is matched exactly, never by prefix (every Windows
// browser starts with the same 40 characters).
function suggestRule(ua) {
  if (!ua) return ["add a Block rule:", '(http.user_agent eq "")'];
  const botName = ua.match(
    /[A-Za-z][A-Za-z0-9_-]*Bot[A-Za-z0-9_-]*|crawler[\w.-]*/i,
  )?.[0];
  if (botName)
    return [
      "add a Block rule:",
      `(http.user_agent contains ${quote(botName)})`,
    ];
  if (ua.startsWith("Mozilla/")) {
    return [
      "note that it looks like a normal browser, which real visitors may share. Use Managed Challenge (never Block), on the website only:",
      `(http.host eq "watchpapa.tv" and http.user_agent eq ${quote(ua)})`,
    ];
  }
  return ["add a Block rule:", `(http.user_agent eq ${quote(ua)})`];
}

export function buildAlertText(agents, { threshold }) {
  const lines = agents.map(
    (a) =>
      `• ${a.count} requests in ${ALERT_WINDOW_MINUTES} min — ${a.ua.slice(0, MAX_AGENT_LENGTH_IN_ALERT) || "(empty user agent)"}`,
  );
  const [advice, expr] = suggestRule(agents[0].ua);
  return [
    `⚠️ watchpapa traffic spike (≥${threshold} unblocked requests / ${ALERT_WINDOW_MINUTES} min from one user agent):`,
    ...lines,
    `If the first one isn't a crawler you want (Googlebot/Bing are fine), go to Cloudflare → watchpapa.tv → Security → Security rules and ${advice}`,
    expr,
  ].join("\n");
}
