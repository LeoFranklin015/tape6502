'use client';
import dynamic from 'next/dynamic';
import { Suspense } from 'react';

const Studio = dynamic(() => import('./Studio'), { ssr: false, loading: () => <p className="hint">Loading the Studio…</p> });

export function StudioClient() {
  return <Suspense><Studio /></Suspense>;
}
