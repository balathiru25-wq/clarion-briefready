import { jsPDF } from 'jspdf';
import {
  buildBriefModel,
  formatRequirementSourceLabel,
} from '@/shared/engine/brief';
import {
  CATEGORY_LABELS,
  type BriefSynthesis,
  type Project,
} from '@/shared/types';

/**
 * Detects characters outside standard Latin/WinAnsi that jsPDF's built-in
 * Helvetica font cannot render cleanly (e.g. Tamil, Devanagari, Arabic, CJK).
 */
export function hasNonLatinScript(text: string): boolean {
  // Allow printable ASCII, Latin-1/Latin Extended-A/B, general punctuation,
  // currency signs we sanitize (₹), bullets, middle dots, and whitespace.
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if (
      code <= 0x024f || // Basic Latin, Latin-1, Latin Extended A/B
      code === 0x2013 || // en dash
      code === 0x2014 || // em dash
      code === 0x2018 || // left single quote
      code === 0x2019 || // right single quote
      code === 0x201c || // left double quote
      code === 0x201d || // right double quote
      code === 0x2022 || // bullet
      code === 0x2026 || // ellipsis
      code === 0x20ac || // euro
      code === 0x20b9 || // rupee (sanitized to Rs.)
      code === 0x2610 || // ballot box (sanitized to [ ])
      code === 0x00b7 // middle dot
    ) {
      continue;
    }
    return true;
  }
  return false;
}

/**
 * Replaces glyphs missing from Helvetica WinAnsi encoding while preserving
 * supported punctuation including curly quotes, em/en dashes, and bullets.
 */
export function sanitizePdfText(text: string): string {
  return text
    .replace(/\u20B9\s*/g, 'Rs. ')
    .replace(/\u2610/g, '[ ]')
    .replace(/\r\n/g, '\n');
}

export interface BuiltBriefPdf {
  doc: jsPDF;
  filename: string;
  usesNonLatin: boolean;
}

export function buildBriefPdfDocument(
  project: Project,
  synthesis: BriefSynthesis | null
): BuiltBriefPdf {
  const model = buildBriefModel(project, synthesis);

  const probeParts: string[] = [
    model.title,
    model.overview ?? '',
    ...model.confirmedOriginal.map((r) => `${r.title} ${r.value ?? ''} ${r.source.quote ?? ''}`),
    ...model.added.map((r) => `${r.title} ${r.value ?? ''} ${r.source.quote ?? ''}`),
    ...model.unclear.map((r) => `${r.title} ${r.value ?? ''}`),
    ...model.openConflicts.map((c) => c.explanation),
    ...model.toBeConfirmed.map((r) => r.title),
    ...model.deliverables.map((d) => d.text),
    ...model.acceptance.map((a) => a.text),
  ];
  const usesNonLatin = probeParts.some((p) => hasNonLatinScript(p));

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 48;
  const maxWidth = pageWidth - margin * 2;
  let y = margin;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  const addSectionHeading = (title: string) => {
    ensureSpace(34);
    y += 14;
    doc.setDrawColor(228, 228, 231);
    doc.line(margin, y - 6, pageWidth - margin, y - 6);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(91, 43, 217);
    doc.text(sanitizePdfText(title), margin, y + 8);
    y += 22;
    doc.setTextColor(24, 24, 27);
  };

  const addWrapped = (
    text: string,
    opts?: {
      bold?: boolean;
      size?: number;
      color?: [number, number, number];
      gap?: number;
      indent?: number;
    }
  ) => {
    const size = opts?.size ?? 9.5;
    const indent = opts?.indent ?? 0;
    doc.setFont('helvetica', opts?.bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    const rgb = opts?.color ?? [39, 39, 42];
    doc.setTextColor(rgb[0], rgb[1], rgb[2]);
    const lines = doc.splitTextToSize(
      sanitizePdfText(text),
      maxWidth - indent
    ) as string[];
    const lineHeight = size * 1.42;
    for (const line of lines) {
      ensureSpace(lineHeight);
      doc.text(line, margin + indent, y);
      y += lineHeight;
    }
    y += opts?.gap ?? 4;
  };

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(91, 43, 217);
  doc.text(sanitizePdfText('BriefReady · Team Clarion'), margin, y);
  y += 20;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(24, 24, 27);
  const titleLines = doc.splitTextToSize(
    sanitizePdfText(model.title),
    maxWidth
  ) as string[];
  for (const line of titleLines) {
    ensureSpace(24);
    doc.text(line, margin, y);
    y += 24;
  }

  const metaParts = [
    model.siteTypeLabel,
    `Status: ${model.phaseLabel}`,
    `Revision ${model.revision}`,
    model.latestApproval
      ? `v${model.latestApproval.version} approved`
      : 'Unapproved draft',
  ];
  addWrapped(metaParts.join('  ·  '), {
    size: 9,
    color: [113, 113, 122],
    gap: 6,
  });

  if (model.latestApproval) {
    addWrapped(
      `Approved by ${model.latestApproval.approvedBy} (${model.latestApproval.role}) on ${new Date(
        model.latestApproval.at
      ).toLocaleString()}`,
      { size: 9, color: [63, 63, 70], gap: 4 }
    );
  }

  // Overview
  if (model.overview) {
    addSectionHeading('Overview');
    addWrapped(model.overview, { size: 10, gap: 8 });
  }

  // Confirmed requirements (original scope)
  addSectionHeading('Confirmed Requirements');
  if (model.confirmedByCategory.length === 0) {
    addWrapped('No confirmed requirements recorded yet.', {
      color: [113, 113, 122],
    });
  } else {
    for (const group of model.confirmedByCategory) {
      addWrapped(group.label, {
        bold: true,
        size: 9.5,
        color: [24, 24, 27],
        gap: 2,
      });
      for (const item of group.items) {
        addWrapped(`${item.title}: ${item.value ?? 'Confirmed'}`, {
          size: 9.5,
          indent: 10,
          gap: 1,
        });
        addWrapped(formatRequirementSourceLabel(item), {
          size: 8.5,
          color: [113, 113, 122],
          indent: 10,
          gap: 5,
        });
      }
    }
  }

  // Added after the original request
  if (model.added.length > 0) {
    addSectionHeading('Added After The Original Request');
    for (const item of model.added) {
      addWrapped(`${item.title}: ${item.value ?? 'Confirmed'}`, {
        size: 9.5,
        indent: 10,
        gap: 1,
      });
      addWrapped(formatRequirementSourceLabel(item), {
        size: 8.5,
        color: [113, 113, 122],
        indent: 10,
        gap: 5,
      });
    }
  }

  // Unclear
  if (model.unclear.length > 0) {
    addSectionHeading('Unclear');
    for (const item of model.unclear) {
      addWrapped(`${item.title}: ${item.value ?? 'Needs clarification'}`, {
        size: 9.5,
        indent: 10,
        gap: 3,
      });
    }
  }

  // Open Conflicts
  if (model.openConflicts.length > 0) {
    addSectionHeading('Open Conflicts');
    for (const c of model.openConflicts) {
      addWrapped(`• ${c.explanation}`, { size: 9.5, indent: 10, gap: 3 });
    }
  }

  // To be confirmed
  addSectionHeading('To Be Confirmed');
  if (model.toBeConfirmed.length === 0) {
    addWrapped('None remaining.', { color: [113, 113, 122] });
  } else {
    for (const item of model.toBeConfirmed) {
      addWrapped(`${item.title} (${CATEGORY_LABELS[item.category]})`, {
        size: 9.5,
        indent: 10,
        gap: 3,
      });
    }
  }

  // Deliverables (confirmed topics only via buildBriefModel)
  if (model.deliverables.length > 0) {
    addSectionHeading('Deliverables');
    for (const d of model.deliverables) {
      const topicSuffix = d.topics.length > 0 ? ` [${d.topics.join(', ')}]` : '';
      addWrapped(`• ${d.text}${topicSuffix}`, { size: 9.5, indent: 6, gap: 4 });
    }
  }

  // Acceptance checks (confirmed topics only via buildBriefModel)
  if (model.acceptance.length > 0) {
    addSectionHeading('Acceptance Checks');
    for (const a of model.acceptance) {
      addWrapped(`[ ] ${a.text}`, { size: 9.5, indent: 6, gap: 4 });
    }
  }

  // Footer page numbers
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(161, 161, 170);
    doc.text(
      sanitizePdfText(
        `Generated by BriefReady (Team Clarion)  ·  Page ${p} of ${pageCount}`
      ),
      margin,
      pageHeight - 24
    );
  }

  const slug =
    model.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'project-brief';
  return { doc, filename: `${slug}-brief.pdf`, usesNonLatin };
}

export function downloadBriefPdf(
  project: Project,
  synthesis: BriefSynthesis | null
): 'downloaded' | 'print_required' {
  const built = buildBriefPdfDocument(project, synthesis);
  if (built.usesNonLatin) {
    return 'print_required';
  }
  built.doc.save(built.filename);
  return 'downloaded';
}
