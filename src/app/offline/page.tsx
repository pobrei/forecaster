"use client";

import { WifiOff, RefreshCw, Home } from 'lucide-react';
import Link from 'next/link';

export default function OfflinePage() {
  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)] flex items-center justify-center p-5">
      <div className="w-full max-w-md border border-[var(--line-strong)] bg-[var(--bg)] p-7 space-y-5">
        <div className="space-y-2.5">
          <div className="inline-flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--muted)]">
            <span className="h-2 w-2 bg-[var(--accent)]" />
            <span>Offline Mode</span>
          </div>
          <div className="flex items-center gap-2.5">
            <WifiOff className="h-5 w-5 text-[var(--accent)] shrink-0" />
            <h1 className="text-xl font-semibold tracking-[-0.025em] text-[var(--ink)]">
              No network connection.
            </h1>
          </div>
          <p className="text-[13px] text-[var(--ink-soft)] leading-relaxed">
            Live weather model synthesis requires an internet connection to query Open-Meteo.
          </p>
        </div>

        <div className="p-3.5 border border-[var(--line)] bg-[var(--surface)]/60 text-[12.5px] text-[var(--ink-soft)] space-y-1.5">
          <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--ink)] font-medium">
            Available offline
          </p>
          <ul className="space-y-1">
            <li>· Inspect previously loaded routes and pacing settings</li>
            <li>· Review cached forecast responses</li>
            <li>· Reconnect to refresh live weather models</li>
          </ul>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mono-btn mono-btn-primary w-full h-10"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry Connection</span>
          </button>

          <Link href="/" className="mono-btn w-full h-10">
            <Home className="h-3.5 w-3.5" />
            <span>Return to Forecaster</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
