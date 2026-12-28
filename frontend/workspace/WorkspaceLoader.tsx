'use client';

import dynamic from 'next/dynamic';

// Projects live in this browser, so the workspace only renders on the client.
export const WorkspaceLoader = dynamic(() => import('./Workspace'), {
  ssr: false,
  loading: () => <p className="p-6" role="status">Opening your workspace</p>,
});
