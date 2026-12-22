import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Loader2, ShieldCheck } from 'lucide-react';
import { useStore } from '@/src/context/StoreContext';
import { NorthSyncLogo } from '@/src/components/ui/NorthSyncLogo';

export function AuthScreen() {
  const { signInWithGoogle, authError } = useStore();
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
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#FAFAFB] bg-dot-subtle p-4 dark:bg-[#0C0D10]">
      {/* Lightweight atmospheric glow */}
      <div className="pointer-events-none fixed inset-0 bg-auth-glow" aria-hidden="true" />

      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-md rounded-2xl border border-[#ECEEF2]/90 bg-white/95 p-8 shadow-xl shadow-slate-900/[0.04] backdrop-blur-sm dark:border-[#1B1D24] dark:bg-[#111216]/95 dark:shadow-black/30"
      >
        <div className="flex items-center gap-3.5">
          <div className="animate-float-soft">
            <NorthSyncLogo size="lg" />
          </div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#14151A] dark:text-[#EDEEF2]">
            NorthSync
          </h1>
        </div>

        {authError && (
          <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
            {authError}
          </div>
        )}

        <div className="mt-7">
          <motion.button
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.99 }}
            onClick={handleGoogle}
            disabled={loading}
            className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#14151A] px-4 py-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#23252E] disabled:opacity-60 dark:bg-[#EDEEF2] dark:text-[#111216] dark:hover:bg-white cursor-pointer"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            <span>{loading ? 'Signing in...' : 'Sign in with Google'}</span>
          </motion.button>
        </div>

        <div className="mt-6 flex items-start gap-2 border-t border-[#ECEEF2] pt-4 text-[11px] text-[#8A909E] dark:border-[#1B1D24]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <p>
            Protected with Google Authentication and live Cloud Firestore security rules. Team changes sync instantaneously across signed-in devices.
          </p>
        </div>
      </motion.div>
    </div>
  );
}
