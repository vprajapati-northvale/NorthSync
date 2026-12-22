import React, { useState } from 'react';
import { FolderKanban, Loader2, ShieldCheck } from 'lucide-react';
import { useStore } from '@/src/context/StoreContext';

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
    <div className="canvas-ambient flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-[#E6E7EF] bg-white p-8 shadow-sm dark:border-[#242938] dark:bg-[#151821]">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#624CD4] text-white shadow-sm">
            <FolderKanban className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-display text-xl font-bold tracking-tight text-[#171923] dark:text-[#EEF0F4]">
              Norfolk
            </h1>
            <p className="text-xs font-medium text-[#7B8396] dark:text-[#8E96AA]">Master Tracker</p>
          </div>
        </div>

        <p className="mt-5 text-sm leading-relaxed text-[#4B5565] dark:text-[#CBD5E1]">
          Centralized operations, task workflows, approvals, and daily accountability across all six Norfolk companies.
        </p>

        {authError && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
            {authError}
          </div>
        )}

        <div className="mt-6 space-y-3">
          <button
            onClick={handleGoogle}
            disabled={loading}
            className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#624CD4] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#533FC0] disabled:opacity-60 cursor-pointer"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            <span>{loading ? 'Signing in...' : 'Sign in with Google'}</span>
          </button>

          <button
            onClick={enterDemoMode}
            className="w-full rounded-xl border border-[#E6E7EF] bg-[#FAFBFD] px-4 py-2.5 text-xs font-semibold text-[#4B5565] transition-colors hover:bg-[#F3F4F8] dark:border-[#262B3A] dark:bg-[#191D28] dark:text-[#CBD5E1] cursor-pointer"
          >
            Explore Sample Demo Mode (Local only)
          </button>
        </div>

        <div className="mt-6 flex items-start gap-2 border-t border-[#F0F1F6] pt-4 text-[11px] text-[#7B8396] dark:border-[#212533] dark:text-[#8E96AA]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <p>
            Protected with Google Authentication and live Cloud Firestore security rules. Team changes sync instantaneously across signed-in devices.
          </p>
        </div>
      </div>
    </div>
  );
}
