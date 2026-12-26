/**
 * Mozilla Open Badges Standard Implementation
 * Based on Open Badges Specification 2.0
 * https://www.imsglobal.org/sites/default/files/Badges/OBv2p0Final/index.html
 */


// Badge Definitions following Open Badges Standard
export const BADGE_DEFINITIONS = {
  FIRST_CONTRIBUTION: {
    id: 'first-contribution',
    name: 'First Contribution',
    description: 'Made your first open source contribution',
    image: '/badges/first-contribution.svg',
    criteria: {
      narrative: 'User must make their first contribution to any open source project tracked on FirstIssue.dev'
    },
    issuer: {
      name: 'FirstIssue.dev',
      url: 'https://firstissue.dev',
      email: 'badges@firstissue.dev'
    },
    type: 'BadgeClass',
    rarity: 'common',
    color: 'blue'
  },
  
  FIRST_MERGE: {
    id: 'first-merge',
    name: 'First Merge',
    description: 'Got your first pull request merged',
    image: '/badges/first-merge.svg',
    criteria: {
      narrative: 'User must have at least one merged pull request in an open source project'
    },
    issuer: {
      name: 'FirstIssue.dev',
      url: 'https://firstissue.dev',
      email: 'badges@firstissue.dev'
    },
    type: 'BadgeClass',
    rarity: 'common',
    color: 'emerald'
  },

  CONTRIBUTOR_5: {
    id: 'contributor-5',
    name: 'Active Contributor',
    description: 'Made 5 contributions to open source',
    image: '/badges/contributor-5.svg',
    criteria: {
      narrative: 'User must make at least 5 contributions to open source projects'
    },
    issuer: {
      name: 'FirstIssue.dev',
      url: 'https://firstissue.dev',
      email: 'badges@firstissue.dev'
    },
    type: 'BadgeClass',
    rarity: 'common',
    color: 'lime'
  },

  CONTRIBUTOR_10: {
    id: 'contributor-10',
    name: 'Dedicated Contributor',
    description: 'Made 10 contributions to open source',
    image: '/badges/contributor-10.svg',
    criteria: {
      narrative: 'User must make at least 10 contributions to open source projects'
    },
    issuer: {
      name: 'FirstIssue.dev',
      url: 'https://firstissue.dev',
      email: 'badges@firstissue.dev'
    },
    type: 'BadgeClass',
    rarity: 'uncommon',
    color: 'indigo'
  },

  CONTRIBUTOR_25: {
    id: 'contributor-25',
    name: 'Prolific Contributor',
    description: 'Made 25 contributions to open source',
    image: '/badges/contributor-25.svg',
    criteria: {
      narrative: 'User must make at least 25 contributions to open source projects'
    },
    issuer: {
      name: 'FirstIssue.dev',
      url: 'https://firstissue.dev',
      email: 'badges@firstissue.dev'
    },
    type: 'BadgeClass',
    rarity: 'rare',
    color: 'pink'
  },

  CONTRIBUTOR_50: {
    id: 'contributor-50',
    name: 'Elite Contributor',
    description: 'Made 50 contributions to open source',
    image: '/badges/contributor-50.svg',
    criteria: {
      narrative: 'User must make at least 50 contributions to open source projects'
    },
    issuer: {
      name: 'FirstIssue.dev',
      url: 'https://firstissue.dev',
      email: 'badges@firstissue.dev'
    },
    type: 'BadgeClass',
    rarity: 'epic',
    color: 'amber'
  },

  CONTRIBUTOR_100: {
    id: 'contributor-100',
    name: 'Centurion',
    description: 'Made 100 contributions to open source',
    image: '/badges/contributor-100.svg',
    criteria: {
      narrative: 'User must make at least 100 contributions to open source projects'
    },
    issuer: {
      name: 'FirstIssue.dev',
      url: 'https://firstissue.dev',
      email: 'badges@firstissue.dev'
    },
    type: 'BadgeClass',
    rarity: 'legendary',
    color: 'red'
  },

  MERGE_MASTER_5: {
    id: 'merge-master-5',
    name: 'Merge Master',
    description: 'Got 5 pull requests merged',
    image: '/badges/merge-master-5.svg',
    criteria: {
      narrative: 'User must have at least 5 merged pull requests'
    },
    issuer: {
      name: 'FirstIssue.dev',
      url: 'https://firstissue.dev',
      email: 'badges@firstissue.dev'
    },
    type: 'BadgeClass',
    rarity: 'uncommon',
    color: 'emerald'
  },

  MERGE_MASTER_10: {
    id: 'merge-master-10',
    name: 'Merge Champion',
    description: 'Got 10 pull requests merged',
    image: '/badges/merge-master-10.svg',
    criteria: {
      narrative: 'User must have at least 10 merged pull requests'
    },
    issuer: {
      name: 'FirstIssue.dev',
      url: 'https://firstissue.dev',
      email: 'badges@firstissue.dev'
    },
    type: 'BadgeClass',
    rarity: 'rare',
    color: 'emerald'
  },

  MERGE_MASTER_25: {
    id: 'merge-master-25',
    name: 'Merge Legend',
    description: 'Got 25 pull requests merged',
    image: '/badges/merge-master-25.svg',
    criteria: {
      narrative: 'User must have at least 25 merged pull requests'
    },
    issuer: {
      name: 'FirstIssue.dev',
      url: 'https://firstissue.dev',
      email: 'badges@firstissue.dev'
    },
    type: 'BadgeClass',
    rarity: 'epic',
    color: 'emerald'
  },

  STREAK_7: {
    id: 'streak-7',
    name: 'Week Warrior',
    description: 'Contributed for 7 consecutive days',
    image: '/badges/streak-7.svg',
    criteria: {
      narrative: 'User must make contributions on 7 consecutive days'
    },
    issuer: {
      name: 'FirstIssue.dev',
      url: 'https://firstissue.dev',
      email: 'badges@firstissue.dev'
    },
    type: 'BadgeClass',
    rarity: 'uncommon',
    color: 'orange'
  },

  STREAK_30: {
    id: 'streak-30',
    name: 'Month Master',
    description: 'Contributed for 30 consecutive days',
    image: '/badges/streak-30.svg',
    criteria: {
      narrative: 'User must make contributions on 30 consecutive days'
    },
    issuer: {
      name: 'FirstIssue.dev',
      url: 'https://firstissue.dev',
      email: 'badges@firstissue.dev'
    },
    type: 'BadgeClass',
    rarity: 'epic',
    color: 'orange'
  },

  PERFECT_SCORE: {
    id: 'perfect-score',
    name: 'Perfect Score',
    description: '100% merge rate with 5+ PRs',
    image: '/badges/perfect-score.svg',
    criteria: {
      narrative: 'User must have 100% merge rate with at least 5 pull requests'
    },
    issuer: {
      name: 'FirstIssue.dev',
      url: 'https://firstissue.dev',
      email: 'badges@firstissue.dev'
    },
    type: 'BadgeClass',
    rarity: 'legendary',
    color: 'yellow'
  },

  EARLY_ADOPTER: {
    id: 'early-adopter',
    name: 'Early Adopter',
    description: 'Joined FirstIssue.dev in the first 150 users',
    image: '/badges/early-adopter.svg',
    criteria: {
      narrative: 'User must be among the first 150 users to join FirstIssue.dev'
    },
    issuer: {
      name: 'FirstIssue.dev',
      url: 'https://firstissue.dev',
      email: 'badges@firstissue.dev'
    },
    type: 'BadgeClass',
    rarity: 'legendary',
    color: 'cyan'
  },

  PROOF_OF_WORK_1: {
    id: 'pow-1',
    name: 'Verified Contributor',
    description: 'Verified your first Proof of Work',
    image: '/badges/pow-1.svg',
    criteria: {
      narrative: 'User must verify at least one merged Pull Request as a Proof of Work credential'
    },
    issuer: {
      name: 'FirstIssue.dev',
      url: 'https://firstissue.dev',
      email: 'badges@firstissue.dev'
    },
    type: 'BadgeClass',
    rarity: 'common',
    color: 'emerald'
  },

  PROOF_OF_WORK_10: {
    id: 'pow-10',
    name: 'Impact Maker',
    description: 'Verified 10 Proof of Work credentials',
    image: '/badges/pow-10.svg',
    criteria: {
      narrative: 'User must verify at least 10 merged Pull Requests as Proof of Work credentials'
    },
    issuer: {
      name: 'FirstIssue.dev',
      url: 'https://firstissue.dev',
      email: 'badges@firstissue.dev'
    },
    type: 'BadgeClass',
    rarity: 'rare',
    color: 'cyan'
  },

  PROOF_OF_WORK_20: {
    id: 'pow-20',
    name: 'Proof of Work Legend',
    description: 'Verified 20 merged PRs in Proof of Work',
    image: '/badges/pow-20.svg',
    criteria: {
      narrative: 'User must verify at least 20 merged Pull Requests as Proof of Work credentials'
    },
    issuer: {
      name: 'FirstIssue.dev',
      url: 'https://firstissue.dev',
      email: 'badges@firstissue.dev'
    },
    type: 'BadgeClass',
    rarity: 'epic',
    color: 'orange'
  },

  PROJECT_BUILDER_1: {
    id: 'project-1',
    name: 'Project Builder',
    description: 'Added your first live project',
    image: '/badges/project-1.svg',
    criteria: {
      narrative: 'User must add at least 1 live project with its tech stack to their profile'
    },
    issuer: {
      name: 'FirstIssue.dev',
      url: 'https://firstissue.dev',
      email: 'badges@firstissue.dev'
    },
    type: 'BadgeClass',
    rarity: 'common',
    color: 'lime'
  },

  PROJECT_ARCHITECT_5: {
    id: 'project-5',
    name: 'Project Architect',
    description: 'Added 5 live projects to your profile',
    image: '/badges/project-5.svg',
    criteria: {
      narrative: 'User must add at least 5 live projects with their tech stacks to their profile'
    },
    issuer: {
      name: 'FirstIssue.dev',
      url: 'https://firstissue.dev',
      email: 'badges@firstissue.dev'
    },
    type: 'BadgeClass',
    rarity: 'rare',
    color: 'amber'
  },

  FIRSTMATE_MENTOR: {
    id: 'firstmate-mentor',
    name: 'FirstMate Mentor',
    description: 'Taught FirstMate AI a solution or correction',
    image: '/badges/firstmate-mentor.svg',
    criteria: {
      narrative: 'User must teach FirstMate AI at least once by submitting a helpful correction or solution'
    },
    issuer: {
      name: 'FirstIssue.dev',
      url: 'https://firstissue.dev',
      email: 'badges@firstissue.dev'
    },
    type: 'BadgeClass',
    rarity: 'rare',
    color: 'lime'
  }
};

export function getBadgeRarityInfo(rarity) {
  const rarityConfig = {
    common: {
      label: 'Common',
      color: 'text-subtle',
      bgColor: 'bg-tint',
      borderColor: 'border-line'
    },
    uncommon: {
      label: 'Uncommon',
      color: 'text-positive',
      bgColor: 'bg-positive/10',
      borderColor: 'border-positive/30'
    },
    rare: {
      label: 'Rare',
      color: 'text-info',
      bgColor: 'bg-sky-500/10',
      borderColor: 'border-sky-500/30'
    },
    epic: {
      label: 'Epic',
      color: 'text-warning',
      bgColor: 'bg-orange-500/10',
      borderColor: 'border-orange-500/30'
    },
    legendary: {
      label: 'Legendary',
      color: 'text-warning',
      bgColor: 'bg-warning/10',
      borderColor: 'border-warning/30'
    }
  };

  return rarityConfig[rarity] || rarityConfig.common;
}

export const ALL_BADGES = Object.values(BADGE_DEFINITIONS);
