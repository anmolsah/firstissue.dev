#!/usr/bin/env node
/**
 * sync-gsoc-orgs.mjs
 *
 * Builds the dataset behind FirstIssue.dev's GSoC section from the official
 * Google Summer of Code archive API (summerofcode.withgoogle.com).
 *
 * Google only publishes a year's accepted organizations on announcement day
 * (GSoC 2027: February 18, 2027). Until then this script ranks every org from
 * past programs by how likely it is to return, using its participation
 * history and how many contributors it mentored.
 *
 * Once Google publishes the target year's list, re-run the script: orgs on the
 * official list are marked `confirmed` automatically.
 *
 * The target year and timeline come from src/config/gsoc.js.
 *
 * Usage:
 *   npm run sync-gsoc
 *   HISTORY_FROM=2022 npm run sync-gsoc
 *
 * Writes:
 *   src/data/gsoc-orgs.json        machine-readable dataset for the UI
 *   docs/GSOC_2027_ORG_LIST.md     human-readable list (rendered on GitHub)
 */
import fs from 'fs';
import path from 'path';
import process from 'process';
import { GSOC_SECTION, getGsocTimelineMap } from '../src/config/gsoc.js';

const API = 'https://summerofcode.withgoogle.com/api';
const TARGET_YEAR = parseInt(process.env.TARGET_YEAR || String(GSOC_SECTION.year), 10);
// The archive API serves org data from 2022 onward; earlier years return nothing.
const HISTORY_FROM = parseInt(process.env.HISTORY_FROM || '2022', 10);
const ROOT = process.cwd();
const JSON_OUT = path.join(ROOT, 'src', 'data', 'gsoc-orgs.json');
const MD_OUT = path.join(ROOT, 'docs', `GSOC_${TARGET_YEAR}_ORG_LIST.md`);

const TIERS = {
  confirmed: { label: 'Confirmed', order: 0 },
  'very-likely': { label: 'Very likely', order: 1 },
  likely: { label: 'Likely', order: 2 },
  possible: { label: 'Possible', order: 3 },
  'long-shot': { label: 'Long shot', order: 4 },
};

async function getJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'firstissue.dev-gsoc-sync' } });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  return res.json();
}

async function fetchOrgs(year) {
  try {
    const data = await getJson(`${API}/program/${year}/organizations/`);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

async function fetchProjects(year) {
  try {
    const data = await getJson(`${API}/projects/?program_slug=${year}`);
    return Object.values(data?.entities?.projects || {});
  } catch {
    return [];
  }
}

const normName = (s = '') =>
  s
    .toLowerCase()
    .replace(/\b(the|foundation|project|organization|org|inc)\b/g, '')
    .replace(/[^a-z0-9]/g, '');

const isEmail = (v = '') => /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(v.trim());

/** Public community links only. Personal email addresses are dropped. */
function communityLinks(org) {
  const seen = new Set();
  const out = [];
  for (const { name, value } of org.direct_comm_methods || []) {
    if (!value || seen.has(value)) continue;
    if (name === 'email') continue;
    if (isEmail(value) && name !== 'mailingList') continue;
    seen.add(value);
    out.push({ type: name, url: value });
  }
  return out;
}

const GITHUB_RESERVED = new Set([
  'orgs', 'sponsors', 'features', 'topics', 'marketplace', 'apps', 'settings', 'about', 'login',
]);
const META_REPO = /gsoc|summer-?of-?code|ideas|\.github(\.io)?$|^google/i;

/**
 * Where to search GitHub for this org's issues: a repo when the org links one
 * specific code repo, otherwise the whole account. Null when the org is not on GitHub.
 */
function githubTarget(org) {
  const urls = [
    org.source_code,
    org.ideas_link,
    org.contributor_guidance_url,
    org.website_url,
    ...(org.contact_links || []).map((c) => c.value),
  ];
  for (const url of urls) {
    const m = String(url || '').match(/github\.com\/([\w.-]+)(?:\/([\w.-]+))?/i);
    if (!m || GITHUB_RESERVED.has(m[1].toLowerCase())) continue;
    const owner = m[1];
    const repo = (m[2] || '').replace(/\.git$/, '');
    const isCodeRepo =
      url === org.source_code &&
      repo &&
      !META_REPO.test(repo) &&
      !/^(issues|wiki|blob|tree|projects|discussions|pulls)$/i.test(repo);
    return isCodeRepo
      ? { owner, repo, query: `repo:${owner}/${repo}` }
      : { owner, repo: null, query: `user:${owner}` };
  }
  return null;
}

function shorten(text = '', max = 320) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max).replace(/\s+\S*$/, '')}…`;
}

function topTags(projects, limit = 8) {
  const counts = new Map();
  for (const p of projects) {
    for (const t of p.tech_tags || []) {
      const k = t.trim().toLowerCase();
      if (k) counts.set(k, (counts.get(k) || 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([tag]) => tag);
}

function tierFor({ years, lastYear, confirmed }) {
  if (confirmed) return 'confirmed';
  const inLast = years.includes(lastYear);
  let streak = 0;
  for (let y = lastYear; years.includes(y); y--) streak++;
  if (inLast && (streak >= 3 || years.length >= 4)) return 'very-likely';
  if (inLast && (streak >= 2 || years.length >= 3)) return 'likely';
  // Orgs sometimes sit out a single year; a long record before the gap still counts.
  if (!inLast && years.includes(lastYear - 1) && years.length >= 3) return 'likely';
  if (inLast || years.includes(lastYear - 1) || years.length >= 3) return 'possible';
  return 'long-shot';
}

/** 0–100. Rewards consistency, recency and mentoring capacity. */
function likelihoodScore({ years, lastYear, slotsByYear, firstYear }) {
  const span = lastYear - firstYear + 1;
  const consistency = years.length / span; // 0..1
  let streak = 0;
  for (let y = lastYear; years.includes(y); y--) streak++;
  const recency = years.includes(lastYear) ? 1 : years.includes(lastYear - 1) ? 0.45 : 0.1;
  const recentSlots = slotsByYear[lastYear] || slotsByYear[lastYear - 1] || 0;
  const capacity = Math.min(1, Math.log2(1 + recentSlots) / Math.log2(1 + 30));
  const score = 45 * consistency + 30 * recency + 15 * (streak / span) + 10 * capacity;
  return Math.round(Math.min(100, score));
}

function mdEscape(s = '') {
  return String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

// Fields the Explore → GSoC tab reads. The browser downloads this file on
// demand, so everything else (and the never-shown long-shot tier) is dropped
// to keep it small. The markdown docs still get the full dataset.
const UI_ORG_FIELDS = [
  'slug', 'name', 'tagline', 'categories', 'techTags', 'topicTags', 'projectTechTags',
  'sourceCode', 'github', 'ideasUrl', 'logoUrl', 'community', 'gsocUrl',
  'years', 'recentSlots', 'tier', 'likelihood',
];

function toUiDataset(dataset) {
  return {
    ...dataset,
    orgs: dataset.orgs
      .filter((o) => o.tier !== 'long-shot')
      .map((o) => Object.fromEntries(UI_ORG_FIELDS.map((k) => [k, o[k]]))),
  };
}

function buildMarkdown(dataset) {
  const { targetYear, historyYears, generatedAt, timeline, orgs, stats } = dataset;
  const lines = [];
  lines.push(`# GSoC ${targetYear}: Likely Participating Organizations`);
  lines.push('');
  lines.push(
    `> Generated ${generatedAt.slice(0, 10)} by \`npm run sync-gsoc\` from the official GSoC archive API. ` +
      `Google publishes the real ${targetYear} list on **${timeline.orgsAnnounced}**. Until then this is a forecast ` +
      `based on ${historyYears[0]}–${historyYears[historyYears.length - 1]} participation. Re-run the script after the ` +
      `announcement to mark confirmed orgs.`
  );
  lines.push('');
  lines.push('## How orgs are ranked');
  lines.push('');
  lines.push('| Tier | Rule | Orgs |');
  lines.push('| --- | --- | --- |');
  lines.push(`| Confirmed | On Google's official ${targetYear} list | ${stats.byTier.confirmed || 0} |`);
  lines.push(
    `| Very likely | In ${historyYears.at(-1)} and returned 3+ years in a row (or 4+ of the last ${historyYears.length}) | ${stats.byTier['very-likely'] || 0} |`
  );
  lines.push(
    `| Likely | In ${historyYears.at(-1)} and 2+ years in a row (or 3+ total), or 3+ years but sat out ${historyYears.at(-1)} only | ${stats.byTier.likely || 0} |`
  );
  lines.push(
    `| Possible | First-timer in ${historyYears.at(-1)}, or a short/patchy record | ${stats.byTier.possible || 0} |`
  );
  lines.push(`| Long shot | Only appeared in older years | ${stats.byTier['long-shot'] || 0} |`);
  lines.push('');
  lines.push(
    '**Slots** = contributors the org mentored in its most recent GSoC year — a rough measure of how many proposals it accepts.'
  );
  lines.push('');

  for (const tier of Object.keys(TIERS)) {
    const group = orgs.filter((o) => o.tier === tier);
    if (!group.length) continue;
    lines.push(`## ${TIERS[tier].label} (${group.length})`);
    lines.push('');
    lines.push(`| Organization | Category | Tech | Years | Slots | Ideas | Source |`);
    lines.push('| --- | --- | --- | --- | --- | --- | --- |');
    for (const o of group) {
      const name = o.website ? `[${mdEscape(o.name)}](${o.website})` : mdEscape(o.name);
      const ideas = o.ideasUrl ? `[ideas](${o.ideasUrl})` : '—';
      const src = o.sourceCode ? `[code](${o.sourceCode})` : '—';
      const yrs = o.years.map((y) => `'${String(y).slice(2)}`).join(' ');
      lines.push(
        `| ${name} | ${mdEscape(o.categories.join(', '))} | ${mdEscape(o.techTags.slice(0, 5).join(', '))} | ${yrs} | ${o.recentSlots} | ${ideas} | ${src} |`
      );
    }
    lines.push('');
  }
  return lines.join('\n');
}

async function main() {
  const historyYears = [];
  for (let y = HISTORY_FROM; y < TARGET_YEAR; y++) historyYears.push(y);

  console.log(`Fetching GSoC orgs for ${historyYears.join(', ')} and target ${TARGET_YEAR}…`);
  const orgLists = {};
  const projectLists = {};
  await Promise.all(
    [...historyYears, TARGET_YEAR].map(async (y) => {
      orgLists[y] = await fetchOrgs(y);
      projectLists[y] = historyYears.includes(y) ? await fetchProjects(y) : [];
    })
  );
  for (const y of historyYears) {
    console.log(`  ${y}: ${orgLists[y].length} orgs, ${projectLists[y].length} projects`);
  }
  const confirmedList = orgLists[TARGET_YEAR];
  console.log(`  ${TARGET_YEAR}: ${confirmedList.length} orgs published so far`);

  const available = historyYears.filter((y) => orgLists[y].length > 0);
  if (!available.length) throw new Error('GSoC API returned no organizations. Aborting.');
  const firstYear = available[0];
  const lastYear = available.at(-1);

  // Merge orgs across years. Slugs are stable for most orgs; fall back to a
  // normalized name so renamed slugs ("python-software-foundation" vs
  // "python") still line up.
  const bySlug = new Map();
  const byName = new Map();
  const records = [];
  const getRecord = (org) => {
    let rec = bySlug.get(org.slug) || byName.get(normName(org.name));
    if (!rec) {
      rec = { slugs: new Set(), years: new Set(), latest: null, latestYear: 0 };
      records.push(rec);
    }
    rec.slugs.add(org.slug);
    bySlug.set(org.slug, rec);
    byName.set(normName(org.name), rec);
    return rec;
  };

  for (const y of [...available, TARGET_YEAR]) {
    for (const org of orgLists[y]) {
      const rec = getRecord(org);
      if (y === TARGET_YEAR) rec.confirmed = true;
      else rec.years.add(y);
      if (y >= rec.latestYear) {
        rec.latest = org;
        rec.latestYear = y;
      }
    }
  }

  const projectsBySlug = new Map();
  for (const y of available) {
    for (const p of projectLists[y]) {
      const key = `${y}:${p.organization_slug}`;
      if (!projectsBySlug.has(key)) projectsBySlug.set(key, []);
      projectsBySlug.get(key).push(p);
    }
  }

  const orgs = records.map((rec) => {
    const o = rec.latest;
    const years = [...rec.years].sort();
    const slots = {};
    const recentProjects = [];
    for (const y of available) {
      let list = [];
      for (const slug of rec.slugs) list = list.concat(projectsBySlug.get(`${y}:${slug}`) || []);
      if (rec.years.has(y)) slots[y] = list.length;
      if (y >= lastYear - 1) recentProjects.push(...list);
    }
    const confirmed = Boolean(rec.confirmed);
    const tier = tierFor({ years, lastYear, confirmed });
    return {
      slug: o.slug,
      name: o.name,
      tagline: o.tagline || '',
      description: shorten(o.description || ''),
      categories: o.categories || [],
      techTags: o.tech_tags || [],
      topicTags: o.topic_tags || [],
      projectTechTags: topTags(recentProjects),
      license: o.license || null,
      website: o.website_url || null,
      sourceCode: o.source_code || null,
      github: githubTarget(o),
      ideasUrl: o.ideas_link || null,
      contributorGuidanceUrl: o.contributor_guidance_url || null,
      aiPolicyUrl: o.ai_policy_url || null,
      logoUrl: o.logo_url || null,
      community: communityLinks(o),
      gsocUrl: `https://summerofcode.withgoogle.com/programs/${rec.latestYear}/organizations/${o.slug}`,
      years,
      yearsCount: years.length,
      firstSeen: years[0] ?? TARGET_YEAR,
      slots,
      totalSlots: Object.values(slots).reduce((a, b) => a + b, 0),
      recentSlots: years.length ? slots[years.at(-1)] ?? 0 : 0,
      confirmed,
      tier,
      likelihood: confirmed ? 100 : likelihoodScore({ years, lastYear, slotsByYear: slots, firstYear }),
      dataFromYear: rec.latestYear,
    };
  });

  orgs.sort(
    (a, b) =>
      TIERS[a.tier].order - TIERS[b.tier].order ||
      b.likelihood - a.likelihood ||
      b.recentSlots - a.recentSlots ||
      a.name.localeCompare(b.name)
  );

  const byTier = {};
  const byCategory = {};
  for (const o of orgs) {
    byTier[o.tier] = (byTier[o.tier] || 0) + 1;
    if (o.tier === 'long-shot') continue;
    for (const c of o.categories) byCategory[c] = (byCategory[c] || 0) + 1;
  }

  const dataset = {
    targetYear: TARGET_YEAR,
    historyYears: available,
    generatedAt: new Date().toISOString(),
    source: 'https://summerofcode.withgoogle.com/api (official GSoC archive)',
    status: confirmedList.length ? 'official-list-published' : 'forecast',
    timeline: { ...getGsocTimelineMap(), sourceUrl: GSOC_SECTION.timelineSourceUrl },
    stats: {
      orgsPerYear: Object.fromEntries(available.map((y) => [y, orgLists[y].length])),
      projectsPerYear: Object.fromEntries(available.map((y) => [y, projectLists[y].length])),
      byTier,
      byCategory,
    },
    tiers: Object.fromEntries(Object.entries(TIERS).map(([k, v]) => [k, v.label])),
    orgs,
  };

  fs.mkdirSync(path.dirname(JSON_OUT), { recursive: true });
  fs.writeFileSync(JSON_OUT, `${JSON.stringify(toUiDataset(dataset))}\n`);
  fs.writeFileSync(MD_OUT, `${buildMarkdown(dataset)}\n`);

  console.log(`\nWrote ${orgs.length} orgs → ${path.relative(ROOT, JSON_OUT)}`);
  console.log(`Wrote list → ${path.relative(ROOT, MD_OUT)}`);
  console.log('By tier:', byTier);
}

main().catch((err) => {
  console.error('GSoC sync failed:', err.message);
  process.exit(1);
});
