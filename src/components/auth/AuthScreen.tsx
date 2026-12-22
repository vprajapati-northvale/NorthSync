import React, { useState } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { useStore } from '@/src/context/StoreContext';
import { NorthSyncLogo } from '@/src/components/ui/NorthSyncLogo';

export function AuthScreen() {
  const { signInWithGoogle, enterDemoMode, authError } = useStore();
  const [loading, setLoading] = useState(false);

  const handleGoogle = async () => {
    setLoading(true);
    try {
      await signInWithGoogle();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAFAFB] p-4 dark:bg-[#0C0D10]">
      <div className="w-full max-w-md rounded-2xl border border-[#ECEEF2] bg-white p-8 dark:border-[#1B1D24] dark:bg-[#111216]">
        <div className="flex items-center gap-3">
          <NorthSyncLogo size="lg" />
          <div>
            <h1 className="font-display text-xl font-semibold tracking-tight text-[#14151A] dark:text-[#EDEEF2]">
              NorthSync
            </h1>
            <p className="text-xs text-[#8A909E]">Master Tracker</p>
          </div>
        </div>

        <p className="mt-5 text-sm leading-relaxed text-[#6B7280] dark:text-[#9CA3B2]">
          Centralized operations, task workflows, approvals, and daily accountability across all six NorthSync companies.
        </p>

        {authError && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
            {authError}
          </div>
        )}

        <div className="mt-6 space-y-2.5">
          <button
            onClick={handleGoogle}
            disabled={loading}
            className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#14151A] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#23252E] disabled:opacity-60 dark:bg-[#EDEEF2] dark:text-[#111216] dark:hover:bg-white cursor-pointer"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            <span>{loading ? 'Signing in...' : 'Sign in with Google'}</span>
          </button>

          <button
            onClick={enterDemoMode}
            className="w-full rounded-xl border border-[#ECEEF2] bg-[#FAFAFB] px-4 py-2.5 text-xs font-medium text-[#4B5565] transition-colors hover:bg-[#F3F4F6] dark:border-[#1F222C] dark:bg-[#161820] dark:text-[#CBD5E1] cursor-pointer"
          >
            Explore Sample Demo Mode (Local only)
          </button>
        </div>

        <div className="mt-6 flex items-start gap-2 border-t border-[#ECEEF2] pt-4 text-[11px] text-[#8A909E] dark:border-[#1B1D24]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <p>
            Protected with Google Authentication and live Cloud Firestore security rules. Team changes sync instantaneously across signed-in devices.
          </p>
        </div>
      </div>
    </div>
  );
}
