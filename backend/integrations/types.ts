// Where later features plug in. Nothing here is built, and nothing in the app pretends it is.
// Each one reads the shared project and hands back something a person still has to accept.
import type { Next, Project, Requirement } from '@/shared/project';

/** Not That!: builds a preview that obeys the client's words, so their reaction shows what is missing. Starts from next.demo. */
export interface PreviewMaker {
  make(project: Project, demo: NonNullable<Next['demo']>): Promise<{ html: string; settles: Requirement['id'][] }>;
}
/** Finds past work of the freelancer that shows what an unclear word could mean. */
export interface PortfolioSource {
  match(requirement: Requirement): Promise<{ title: string; url: string }[]>;
}
/** A link the client can answer on. Answers come back as a client source, the same as a pasted reply. */
export interface ClientLink {
  create(project: Project): Promise<{ url: string }>;
  answers(projectId: string): Promise<{ questionId: string; text: string }[]>;
}
/** Sends the message people copy by hand today. A person must press send. */
export interface MessageChannel {
  send(to: string, text: string): Promise<{ id: string }>;
}
/** Points out engineering duties such as backups or data protection. Always shown as suggestions. */
export interface EngineeringAdvisor {
  review(project: Project): Promise<{ title: string; why: string; requirementIds: Requirement['id'][] }[]>;
}
