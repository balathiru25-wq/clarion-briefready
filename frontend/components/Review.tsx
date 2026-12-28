import type { ExtractResponse } from "@/shared/api";
import type { RequirementStatus } from "@/shared/project";

const groups: { status: RequirementStatus; title: string }[] = [
  { status: "confirmed", title: "Confirmed" },
  { status: "unclear", title: "Unclear" },
  { status: "missing", title: "Missing" },
];

export function Review({ project, isSample }: ExtractResponse) {
  return (
    <section aria-label="Review" className="mt-10">
      {isSample && <p className="mb-4 rounded bg-amber-100 p-3">Sample data. No AI is connected yet.</p>}
      <div className="grid gap-8 md:grid-cols-2">
        <div>
          <h2 className="text-xl font-bold">Original message</h2>
          <blockquote className="mt-3 whitespace-pre-wrap break-words border-l-4 border-neutral-300 pl-4">{project.originalMessage}</blockquote>
        </div>
        <div>
          {groups.map(({ status, title }) => {
            const items = project.requirements.filter((r) => r.status === status);
            return (
              <div key={status} className="mb-6">
                <h2 className="text-xl font-bold">{title} ({items.length})</h2>
                <ul className="mt-2">
                  {items.map((r) => (
                    <li key={r.id} className="border-b border-neutral-200 py-2">
                      {r.text}
                      <span className="block text-sm text-neutral-600">{r.quote ? `“${r.quote}”` : "To be confirmed"}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
