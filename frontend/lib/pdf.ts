import type { Project } from '@/shared/project';
import { briefText } from '@/shared/briefView';

const slug = (p: Project) => p.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'brief';

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export const downloadText = (p: Project) => save(new Blob([briefText(p)], { type: 'text/markdown;charset=utf-8' }), `${slug(p)}-brief.md`);

/** Returns false when the brief uses letters the built-in PDF fonts lack (such as Tamil). The caller then opens the print window. */
export async function downloadPdf(p: Project): Promise<boolean> {
  const text = briefText(p).replace(/₹\s*/g, 'Rs. ').replace(/[\u2009\u202f\u00a0]/g, ' ');
  if (/[^\u0000-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026\u20ac]/.test(text)) return false;
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const [w, h, m] = [doc.internal.pageSize.getWidth(), doc.internal.pageSize.getHeight(), 54];
  let y = m;
  const put = (line: string, size: number, bold: boolean, before: number, indent = 0) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size);
    y += before;
    for (const part of doc.splitTextToSize(line, w - m * 2 - indent) as string[]) {
      if (y > h - m) { doc.addPage(); y = m; doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size); }
      doc.text(part, m + indent, y);
      y += size * 1.45;
    }
  };
  for (const line of text.split('\n')) {
    const clean = line.replaceAll('**', '');
    if (line.startsWith('# ')) put(clean.slice(2), 22, true, 6);
    else if (line.startsWith('## ')) put(clean.slice(3), 13, true, 16);
    else if (line.startsWith('- ')) put(clean.startsWith('- [') ? clean.slice(2) : `•  ${clean.slice(2)}`, 10.5, false, 3, 4);
    else if (line.trim()) put(clean.trim(), 10.5, false, 2, line.startsWith('  ') ? 16 : 0);
  }
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) { doc.setPage(i).setFont('helvetica', 'normal').setFontSize(8).text(`${p.title}   Page ${i} of ${pages}   Made with Brief Ready`, m, h - 26); }
  save(doc.output('blob'), `${slug(p)}-brief.pdf`);
  return true;
}
