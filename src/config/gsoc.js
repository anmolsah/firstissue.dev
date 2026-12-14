/**
 * GSoC season section (Explore → "GSoC <year>" tab).
 *
 * This is the only file to touch each season:
 *
 *   Turn the section off early   → set `enabled: false`.
 *   It turns itself off          → automatically at `hideAfter` (coding start).
 *   Bring it back next year      → bump `year`, update `timeline` from
 *                                   developers.google.com/open-source/gsoc/timeline,
 *                                   set `enabled: true`, then run `npm run sync-gsoc`
 *                                   to rebuild src/data/gsoc-orgs.json.
 *
 * Kept dependency-free so scripts/sync-gsoc-orgs.mjs can import it in Node.
 */
export const GSOC_SECTION = {
  enabled: true,
  year: 2027,
  // Hide the tab once the coding period starts.
  hideAfter: "2027-05-24T00:00:00Z",
  // Docs section in firstissue-doc/ that holds the prep guide.
  docsSection: "gsoc-2027",
  timeline: [
    { id: "orgApplicationsOpen", date: "2027-01-18T18:00:00Z", label: "Organizations start applying to Google" },
    { id: "orgApplicationsClose", date: "2027-02-02T18:00:00Z", label: "Organization application deadline" },
    { id: "orgsAnnounced", date: "2027-02-18T18:00:00Z", label: "Accepted organizations announced" },
    { id: "contributorApplicationsOpen", date: "2027-03-15T18:00:00Z", label: "Contributor applications open" },
    { id: "contributorApplicationsClose", date: "2027-03-30T18:00:00Z", label: "Contributor application deadline" },
    { id: "contributorsAnnounced", date: "2027-04-29T18:00:00Z", label: "Accepted contributors announced" },
    { id: "codingStarts", date: "2027-05-24T00:00:00Z", label: "Coding begins" },
  ],
  timelineSourceUrl: "https://developers.google.com/open-source/gsoc/timeline",
};

export const GSOC_TAB_ID = "gsoc";

/** True while the GSoC tab should be shown. */
export function isGsocSectionLive(now = Date.now()) {
  return Boolean(GSOC_SECTION.enabled) && now < Date.parse(GSOC_SECTION.hideAfter);
}

/** The next upcoming milestone, or null once all have passed. */
export function getNextGsocMilestone(now = Date.now()) {
  return GSOC_SECTION.timeline.find((m) => Date.parse(m.date) > now) || null;
}

/** Map of milestone id → ISO date, for the generated dataset. */
export function getGsocTimelineMap() {
  return Object.fromEntries(GSOC_SECTION.timeline.map((m) => [m.id, m.date.slice(0, 10)]));
}
