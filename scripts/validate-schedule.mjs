import { readFileSync } from "node:fs";

const file = process.argv[2];
const { generatedAt, activities, sessions, errors, totals } = JSON.parse(readFileSync(file, "utf8"));

if (![activities, sessions, errors].every(Array.isArray) || !Number.isFinite(Date.parse(generatedAt))) {
  throw new Error("Invalid schedule structure or timestamp");
}

console.log(`${generatedAt}: ${activities.length} activities, ${sessions.length} sessions, ${errors.length} errors`);
if (errors.length || !activities.length || !sessions.length) {
  throw new Error("Refusing to publish an empty or incomplete schedule. Inspect the scrape artifact.");
}
if (
  totals?.matchedSingleSessionActivities !== activities.length ||
  totals.scrapedActivities !== activities.length ||
  totals.sessionCount !== sessions.length ||
  totals.errors !== errors.length
) {
  throw new Error("Schedule totals do not match the full scrape");
}

const ids = new Set(activities.map((activity) => activity.activityId));
if (sessions.some((s) => !ids.has(s.activityId) || !Number.isFinite(Date.parse(s.start)))) {
  throw new Error("Invalid session activity or start time");
}
