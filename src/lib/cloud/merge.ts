// Combines what this browser holds with what the account holds. Pure functions.
import type { Project } from "@/lib/state/project";
import type { CloudProject, UnreadableProject } from "./types";

export interface LocalCopy {
  projects: Project[];
  versions: Record<string, number>; // the account version each project was last in step with
  dirty: string[]; // changed here and not saved yet
  deleted: string[]; // deleted here and not removed from the account yet
}
export const EMPTY_COPY: LocalCopy = { projects: [], versions: {}, dirty: [], deleted: [] };

/** The id a guest project gets when the account already holds a different one under its own id. The same every time, so a repeated move adds nothing. */
export const guestCopyId = (p: Project) => `${p.id}-${Date.parse(p.updatedAt).toString(36)}`;

/** Adds guest projects under their own ids, so moving them twice changes nothing. One that was changed after it moved is added as a copy. */
export function addGuestProjects(local: LocalCopy, guest: Project[]): LocalCopy {
  const mine = new Map(local.projects.map((p) => [p.id, p]));
  const known = new Set([...mine.keys(), ...local.deleted]);
  const added = guest.flatMap((p) => {
    if (!known.has(p.id)) return [p];
    const here = mine.get(p.id);
    if (!here || p.updatedAt <= here.updatedAt || JSON.stringify({ ...p, updatedAt: "" }) === JSON.stringify({ ...here, updatedAt: "" })) return [];
    const id = guestCopyId(p);
    return known.has(id) ? [] : [{ ...p, id, title: `${p.title} (copy)`, titleEdited: true }];
  });
  return { ...local, projects: [...added, ...local.projects], dirty: [...local.dirty, ...added.map((p) => p.id)] };
}

/** Unsaved work here is kept. Everything else follows the account. */
export function mergeCloud(local: LocalCopy, all: (CloudProject | UnreadableProject)[]): LocalCopy {
  const cloud = all.filter((c): c is CloudProject => c.project !== null);
  const strange = new Set(all.flatMap((c) => (c.project ? [] : [c.id])));
  const saved = new Map(cloud.map((c) => [c.project.id, c]));
  const mine = new Map(local.projects.map((p) => [p.id, p]));
  const dirty = local.dirty.filter((id) => {
    const here = mine.get(id);
    const there = saved.get(id);
    // Already moved by an earlier visit that stopped before the guest copy was cleared.
    const alreadyMoved = there && !local.versions[id] && here && there.project.updatedAt >= here.updatedAt;
    return here && !alreadyMoved;
  });
  const keep = new Set(dirty);
  const gone = new Set(local.deleted);
  const projects = [
    // The account's copy cannot be read here, so the one this browser has stays.
    ...local.projects.filter((p) => keep.has(p.id) || strange.has(p.id)),
    ...cloud.filter((c) => !keep.has(c.project.id) && !gone.has(c.project.id)).map((c) => c.project),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const versions = Object.fromEntries(
    projects.map((p) => [p.id, keep.has(p.id) || strange.has(p.id) ? (local.versions[p.id] ?? 0) : saved.get(p.id)!.version]),
  );
  return { projects, versions, dirty, deleted: local.deleted.filter((id) => saved.has(id) || strange.has(id)) };
}
