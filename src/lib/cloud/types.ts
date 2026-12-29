import type { Project } from "@/lib/state/project";

export interface CloudProject {
  project: Project;
  version: number;
}
/** A project written by a newer version of the app. It is left alone, never dropped or overwritten. */
export interface UnreadableProject {
  id: string;
  project: null;
}
export type SaveResult = { status: "saved"; version: number } | { status: "conflict"; current: CloudProject };

/** What the project store needs from the account. Tests use a fake one. */
export interface Cloud {
  list(): Promise<(CloudProject | UnreadableProject)[]>;
  /** `base` is the version this browser last saw, or 0 for a project that was never saved. */
  save(project: Project, base: number): Promise<SaveResult>;
  remove(id: string): Promise<void>;
  token(fresh?: boolean): Promise<string>;
}
