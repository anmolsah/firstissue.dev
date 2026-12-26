// FirstIssue impact v1. Keep issued records unchanged, including pre-cap scores.
export const IMPACT_DESCRIPTION =
  "v1 gives 10 points per merged PR, 1 per 10 added lines, 1 per 20 deleted lines and 5 per comment or review comment. Repositories above 100, 1,000 or 10,000 stars add 10, 30 or 50 points. Each proof is capped at 100.";

function count(value) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

export function impactPoints(value) {
  return Math.min(100, count(value));
}

export function totalImpactPoints(proofs) {
  return proofs.reduce((total, proof) => total + impactPoints(proof.impact_score), 0);
}

export function scoreMergedPR(pr, repoStars) {
  const stars = count(repoStars);
  const bonus = stars > 10000 ? 50 : stars > 1000 ? 30 : stars > 100 ? 10 : 0;
  return impactPoints(10 + Math.floor(count(pr.additions) / 10) + Math.floor(count(pr.deletions) / 20)
    + 5 * (count(pr.comments) + count(pr.review_comments)) + bonus);
}
