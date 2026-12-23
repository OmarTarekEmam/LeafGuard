export const MAX_CLEAR_IMAGE_AGE_DAYS = 5;

export function fieldFreshness(latestClearPassDate, now = new Date()) {
  if (!latestClearPassDate) {
    return { stale: true, message: "No clear satellite analysis is saved for this field yet." };
  }
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const pass = Date.parse(`${latestClearPassDate}T00:00:00Z`);
  if (!Number.isFinite(pass)) return { stale: true, message: "The latest image date is unavailable." };
  const age = Math.floor((today - pass) / 86400000);
  return age > MAX_CLEAR_IMAGE_AGE_DAYS
    ? { stale: true, message: `The latest clear image is ${age} days old (${latestClearPassDate}).` }
    : { stale: false, message: "" };
}
