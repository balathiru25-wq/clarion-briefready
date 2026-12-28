'use client';

import dynamic from 'next/dynamic';

// Projects live in this browser, so the app renders on the client only.
export const AppLoader = dynamic(() => import('./App'), { ssr: false, loading: () => <p role="status" className="p-6">Opening Brief Ready</p> });
