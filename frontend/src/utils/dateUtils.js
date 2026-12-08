const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export function formatShortDate(isoDate) {
  if (!isoDate) return "";
  const [y, m, d] = isoDate.split("-").map(Number);
  return `${String(d).padStart(2, "0")} ${MONTHS[m - 1]}'${String(y).slice(-2)}`;
}

export function formatLongDate(isoDate) {
  if (!isoDate) return "—";
  const [y, m, d] = isoDate.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

export function computeNextPassFromTimeline(timeline, backendFallback) {
  if (!Array.isArray(timeline) || timeline.length === 0) {
    return backendFallback || null;
  }

  const dayNums = [
    ...new Set(
      timeline
        .map((item) => item?.date)
        .filter(Boolean)
        .map((iso) => {
          const [y, m, d] = iso.split("-").map(Number);
          return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
        })
    ),
  ].sort((a, b) => a - b);

  if (dayNums.length === 0) return backendFallback || null;

  const latestPass = dayNums[dayNums.length - 1];
  const now = new Date();
  const todayNum = Math.floor(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / 86400000
  );

  const recent = dayNums.filter((d) => latestPass - d <= 30);
  const activeSet = recent.length > 0 ? recent : dayNums;

  const latestByPhase = new Map();
  for (const d of activeSet) {
    const phase = ((d % 5) + 5) % 5;
    if (!latestByPhase.has(phase) || d > latestByPhase.get(phase)) {
      latestByPhase.set(phase, d);
    }
  }

  let earliestNext = Infinity;
  for (const lastDay of latestByPhase.values()) {
    let nxt = lastDay + 5;
    while (nxt <= latestPass || nxt < todayNum) {
      nxt += 5;
    }
    if (nxt < earliestNext) earliestNext = nxt;
  }

  if (!Number.isFinite(earliestNext)) return backendFallback || null;
  return new Date(earliestNext * 86400000).toISOString().slice(0, 10);
}