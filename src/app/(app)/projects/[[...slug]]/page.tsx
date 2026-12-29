import type { Metadata } from "next";
import { ProjectsRoute } from "@/components/projects/ProjectPage";

export const metadata: Metadata = { title: "Projects | Brief Ready" };

export default function Page() {
  return <ProjectsRoute />;
}
