import type { Metadata } from 'next';
import { WorkspaceLoader } from '@/frontend/workspace/WorkspaceLoader';

export const metadata: Metadata = { title: 'Workspace | Clarion' };

export default function BriefPage() {
  return <WorkspaceLoader />;
}
