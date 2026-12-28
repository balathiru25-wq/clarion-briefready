// Invented sample project, used until a real AI is connected.
import type { ProjectState } from "@/shared/project";

export const bakerySample: ProjectState = {
  version: 1,
  originalMessage: "Build a modern bakery website quickly, with a menu and ordering.",
  requirements: [
    { id: "r1", topic: "project_type", text: "Bakery website", status: "confirmed", quote: "bakery website", source: "client_message", addedAfterOriginal: false },
    { id: "r2", topic: "menu", text: "Menu page", status: "confirmed", quote: "a menu", source: "client_message", addedAfterOriginal: false },
    { id: "r3", topic: "ordering", text: "Some way to order", status: "confirmed", quote: "ordering", source: "client_message", addedAfterOriginal: false },
    { id: "r4", topic: "visual_style", text: "What modern means to this client", status: "unclear", quote: "modern", source: "client_message", addedAfterOriginal: false },
    { id: "r5", topic: "launch_date", text: "Launch date", status: "unclear", quote: "quickly", source: "client_message", addedAfterOriginal: false },
    { id: "r6", topic: "ordering_method", text: "How customers order", status: "missing", addedAfterOriginal: false },
    { id: "r7", topic: "payment", text: "How customers pay", status: "missing", addedAfterOriginal: false },
    { id: "r8", topic: "content_owner", text: "Who supplies photos and menu text", status: "missing", addedAfterOriginal: false },
  ],
  rejectedSuggestions: [],
  rejectionsInARow: 0,
  approvedByFreelancer: false,
};
