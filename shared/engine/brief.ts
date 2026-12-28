import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  SITE_TYPE_LABELS,
  type Approval,
  type BriefSynthesis,
  type BriefSynthesisItem,
  type Category,
  type Conflict,
  type Project,
  type Requirement,
} from '@/shared/types';

export interface BriefCategoryGroup {
  category: Category;
  label: string;
  items: Requirement[];
}

export interface BriefModel {
  title: string;
  siteTypeLabel: string;
  phaseLabel: string;
  revision: number;
  latestApproval: Approval | null;
  overview: string | null;
  confirmedByCategory: BriefCategoryGroup[];
  confirmedOriginal: Requirement[];
  added: Requirement[];
  unclear: Requirement[];
  openConflicts: Conflict[];
  toBeConfirmed: Requirement[];
  openItemsForApproval: Requirement[];
  deliverables: BriefSynthesisItem[];
  acceptance: BriefSynthesisItem[];
  isEmpty: boolean;
  canApprove: {
    allowed: boolean;
    blockers: string[];
    needsOpenAcknowledgement: boolean;
  };
}

export function formatRequirementSourceLabel(req: Requirement): string {
  switch (req.source.kind) {
    case 'client_quote':
      return req.source.quote ? `Client quote: "${req.source.quote}"` : 'Client quote';
    case 'client_choice':
      return 'Client choice';
    case 'client_text':
      return 'Client note';
    case 'ai_accepted':
      return 'Suggested & accepted';
    default:
      return 'Open item';
  }
}

export function filterConfirmedBriefSynthesis(
  synthesis: BriefSynthesis,
  project: Project
): BriefSynthesis {
  const confirmedTopics = new Set(
    project.requirements
      .filter((r) => r.status === 'confirmed')
      .map((r) => r.topic)
  );
  const keepConfirmedOnly = (item: { text: string; topics: string[] }) =>
    item.topics.length > 0 &&
    item.topics.every((topic) => confirmedTopics.has(topic));

  return {
    overview: synthesis.overview,
    deliverables: synthesis.deliverables.filter(keepConfirmedOnly),
    acceptance: synthesis.acceptance.filter(keepConfirmedOnly),
  };
}

export function buildDeterministicBriefSynthesis(
  project: Project
): BriefSynthesis {
  const confirmed = project.requirements.filter((r) => r.status === 'confirmed');
  const added = confirmed.filter((r) => r.scope === 'added');

  if (confirmed.length === 0) {
    return {
      overview:
        'Generated from rules: No confirmed requirements have been recorded yet.',
      deliverables: [],
      acceptance: [],
    };
  }

  const goal = confirmed.find((r) => r.category === 'goal');
  const timeline = confirmed.find((r) => r.category === 'timeline');
  const siteLabel = SITE_TYPE_LABELS[project.siteType];

  const intro = goal?.value
    ? `${project.title} is a ${siteLabel.toLowerCase()} project focused on ${goal.value.toLowerCase()}.`
    : `${project.title} is a ${siteLabel.toLowerCase()} project.`;

  const summary = [`Generated from rules: ${intro}`];
  if (timeline?.value) {
    summary.push(`Target launch timeline: ${timeline.value}.`);
  }
  summary.push(
    `Includes ${confirmed.length} confirmed decision${confirmed.length === 1 ? '' : 's'}${
      added.length > 0 ? ` (${added.length} added after the initial request)` : ''
    }.`
  );

  const deliverables = confirmed.map((r) => ({
    text: `${r.title}: ${r.value ?? 'Confirmed'}`,
    topics: [r.topic],
  }));

  const acceptance = confirmed.map((r) => ({
    text: `Verify that "${r.title}" works as agreed (${r.value ?? 'confirmed'}).`,
    topics: [r.topic],
  }));

  return filterConfirmedBriefSynthesis(
    {
      overview: summary.join(' '),
      deliverables,
      acceptance,
    },
    project
  );
}

/**
 * Single canonical brief model used identically by:
 *  - On-screen brief (LiveBriefPanel & ApprovalModal)
 *  - Copied text (formatBriefAsText)
 *  - Exported PDF (downloadBriefPdf)
 * so all three representations can never diverge.
 */
export function buildBriefModel(
  project: Project,
  synthesis: BriefSynthesis | null
): BriefModel {
  const rejectedSet = new Set(project.rejectedTopics);
  const activeReqs = project.requirements.filter(
    (r) => r.status !== 'rejected' && !rejectedSet.has(r.topic)
  );

  const confirmedOriginal = activeReqs.filter(
    (r) => r.status === 'confirmed' && r.scope === 'original'
  );
  const added = activeReqs.filter(
    (r) => r.status === 'confirmed' && r.scope === 'added'
  );
  const unclear = activeReqs.filter((r) => r.status === 'unclear');
  const toBeConfirmed = activeReqs.filter(
    (r) => r.status === 'deferred' || r.status === 'missing'
  );
  const openConflicts = project.conflicts.filter((c) => c.status === 'open');
  const openItemsForApproval = [...unclear, ...toBeConfirmed];

  const confirmedByCategory: BriefCategoryGroup[] = CATEGORY_ORDER.map((cat) => ({
    category: cat,
    label: CATEGORY_LABELS[cat],
    items: confirmedOriginal.filter((r) => r.category === cat),
  })).filter((g) => g.items.length > 0);

  const filteredSynthesis = synthesis
    ? filterConfirmedBriefSynthesis(synthesis, project)
    : null;

  const isEmpty =
    confirmedOriginal.length === 0 && added.length === 0 && unclear.length === 0;

  const blockers: string[] = [];
  if (openConflicts.length > 0) {
    blockers.push(
      `Resolve ${openConflicts.length} open conflict${openConflicts.length === 1 ? '' : 's'} first.`
    );
  }
  if (isEmpty) {
    blockers.push('Add at least one requirement before approving.');
  }

  const latestApproval = project.approvals[project.approvals.length - 1] ?? null;
  const phaseLabel =
    project.phase === 'approved'
      ? 'Approved'
      : project.phase === 'review'
      ? 'In review'
      : 'Draft';

  return {
    title: project.title,
    siteTypeLabel: SITE_TYPE_LABELS[project.siteType],
    phaseLabel,
    revision: project.revision,
    latestApproval,
    overview: filteredSynthesis?.overview ?? null,
    confirmedByCategory,
    confirmedOriginal,
    added,
    unclear,
    openConflicts,
    toBeConfirmed,
    openItemsForApproval,
    deliverables: filteredSynthesis?.deliverables ?? [],
    acceptance: filteredSynthesis?.acceptance ?? [],
    isEmpty,
    canApprove: {
      allowed: blockers.length === 0,
      blockers,
      needsOpenAcknowledgement: openItemsForApproval.length > 0,
    },
  };
}

export function formatBriefAsText(
  project: Project,
  synthesis: BriefSynthesis | null
): string {
  const model = buildBriefModel(project, synthesis);
  const lines: string[] = [];

  lines.push(model.title.toUpperCase());
  lines.push(`Type: ${model.siteTypeLabel}`);
  lines.push(`Status: ${model.phaseLabel} · Revision ${model.revision}`);
  if (model.latestApproval) {
    lines.push(
      `Latest approval: v${model.latestApproval.version} by ${model.latestApproval.approvedBy} (${model.latestApproval.role}) on ${new Date(
        model.latestApproval.at
      ).toLocaleDateString()}`
    );
  }
  lines.push('');

  if (model.overview) {
    lines.push('OVERVIEW');
    lines.push(model.overview);
    lines.push('');
  }

  lines.push('CONFIRMED REQUIREMENTS');
  if (model.confirmedByCategory.length === 0) {
    lines.push('- None confirmed yet.');
  } else {
    for (const group of model.confirmedByCategory) {
      lines.push(`[${group.label}]`);
      for (const item of group.items) {
        lines.push(
          `- ${item.title}: ${item.value ?? 'Confirmed'} (${formatRequirementSourceLabel(item)})`
        );
      }
    }
  }
  lines.push('');

  if (model.added.length > 0) {
    lines.push('ADDED AFTER THE ORIGINAL REQUEST');
    for (const item of model.added) {
      lines.push(
        `- ${item.title}: ${item.value ?? 'Confirmed'} (${formatRequirementSourceLabel(item)})`
      );
    }
    lines.push('');
  }

  if (model.unclear.length > 0) {
    lines.push('UNCLEAR');
    for (const item of model.unclear) {
      lines.push(`- ${item.title}: ${item.value ?? 'Needs clarification'}`);
    }
    lines.push('');
  }

  if (model.openConflicts.length > 0) {
    lines.push('OPEN CONFLICTS');
    for (const c of model.openConflicts) {
      lines.push(`- ${c.explanation}`);
    }
    lines.push('');
  }

  lines.push('TO BE CONFIRMED');
  if (model.toBeConfirmed.length === 0) {
    lines.push('- None remaining.');
  } else {
    for (const item of model.toBeConfirmed) {
      lines.push(`- ${item.title} (${CATEGORY_LABELS[item.category]})`);
    }
  }

  if (model.deliverables.length > 0) {
    lines.push('');
    lines.push('DELIVERABLES');
    for (const d of model.deliverables) {
      lines.push(`- ${d.text}`);
    }
  }

  if (model.acceptance.length > 0) {
    lines.push('');
    lines.push('ACCEPTANCE CHECKS');
    for (const a of model.acceptance) {
      lines.push(`- [ ] ${a.text}`);
    }
  }

  return lines.join('\n');
}

export function formatOpenQuestionsAsText(project: Project): string {
  const model = buildBriefModel(project, null);
  const lines: string[] = [];

  lines.push(`OPEN QUESTIONS — ${model.title}`);
  lines.push('');

  if (model.openConflicts.length > 0) {
    lines.push('CONFLICTS TO RESOLVE');
    for (const c of model.openConflicts) {
      lines.push(`- ${c.explanation}`);
    }
    lines.push('');
  }

  if (model.openItemsForApproval.length === 0) {
    lines.push('No open questions remain.');
  } else {
    for (const item of model.openItemsForApproval) {
      const label =
        item.status === 'unclear'
          ? 'Needs clarification'
          : item.status === 'deferred'
          ? 'To be confirmed'
          : 'Open decision';
      lines.push(`- [${label}] ${item.title} (${CATEGORY_LABELS[item.category]})`);
    }
  }

  return lines.join('\n');
}
