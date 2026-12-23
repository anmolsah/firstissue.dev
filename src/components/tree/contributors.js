export const cohorts = {
  all: "All cohorts",
  genesis: "Genesis",
  core: "Canopy Core",
  milestones: "Milestones",
  sprouts: "Fresh Sprouts",
};

export function prepareContributors(data) {
  return data.map((entry, index) => {
    const id = String(entry.id ?? index + 1);
    const leaf = "#" + id.padStart(3, "0");
    const name = entry.name || entry.github;
    const cohort = entry.role === "Maintainer" || entry.branch === "root" || index === 0
      ? "genesis" : entry.branch === "left" ? "core" : entry.branch === "right" ? "milestones" : "sprouts";
    const initials = name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase();
    const keywords = [name, "@" + entry.github, leaf, entry.message].join(" ").toLowerCase();
    return { ...entry, id, leaf, name, cohort, initials, keywords };
  }).reverse();
}

export const sizes = { compact: 15, wide: 36 };

// Balance short last pages around the middle of the crown.
export function leafPositions(count, compact, grid) {
  const cols = compact ? 5 : 9;
  const rows = grid ? Math.ceil(count / cols) : Math.min(compact ? 4 : 5, Math.ceil(Math.sqrt(count)));
  if (!count) return [];
  const weights = grid ? Array(rows).fill(cols) : rows <= 2 ? Array(rows).fill(1)
    : rows === 3 ? [3, 5, 3] : rows === 4 ? [3, 5, 4, 3] : [5, 8, 10, 8, 5];
  const total = weights.reduce((a, b) => a + b, 0);
  let sum = 0, used = 0;
  return weights.flatMap((weight, row) => {
    sum += weight;
    const length = grid ? Math.min(cols, count - used) : Math.round(count * sum / total) - used;
    used += length;
    const spacing = compact ? 17 : 9;
    const y = (grid ? 50 : 41) + (row - (rows - 1) / 2) * (compact ? 17 : 13.5);
    return Array.from({ length }, (_, col) => ({
      left: (50 + (col - (length - 1) / 2) * spacing) + "%",
      top: y + "%",
    }));
  });
}
