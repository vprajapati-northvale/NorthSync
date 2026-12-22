import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Clock, LogOut, Send, ShieldCheck, XCircle } from 'lucide-react';
import { useStore } from '@/src/context/StoreContext';
import { NorthSyncLogo } from '@/src/components/ui/NorthSyncLogo';

export function AccessLounge() {
  const {
    authUser,
    currentMemberStatus,
    myRequestNote,
    updateMyAccessRequestNote,
    signOutUser,
  } = useStore();

  const [note, setNote] = useState(myRequestNote || '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setNote(myRequestNote || '');
  }, [myRequestNote]);

  const isRejected = currentMemberStatus === 'rejected';
  const displayName = authUser?.displayName || authUser?.email?.split('@')[0] || 'Team member';
  const initials = displayName
    .trim()
    .split(/\s+/)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const handleSubmitNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return;
    setSaving(true);
    setSaved(false);
    try {
      await updateMyAccessRequestNote(note.trim());
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  const quickHints = [
    'CA for VSE Capitals',
    'CS for Northvale',
    'Team member — all companies',
  ];

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#FAFAFB] p-5 dark:bg-[#0C0D10]">
      {/* Subtle architectural compass grid background */}
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.35] dark:opacity-[0.14]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, #C7CBD6 1px, transparent 0)',
          backgroundSize: '28px 28px',
        }}
        aria-hidden="true"
      />

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-[460px] rounded-2xl border border-[#ECEEF2] bg-white p-8 shadow-sm dark:border-[#1B1D24] dark:bg-[#111216]"
      >
        {/* Top brand mark */}
        <div className="flex items-center justify-between">
          <NorthSyncLogo size="md" showWordmark subtitle="Access Lounge" />
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${
              isRejected
                ? 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300'
                : 'bg-[#F4F2FE] text-[#5B45D6] dark:bg-[#7661E2]/15 dark:text-[#C5BAFC]'
            }`}
          >
            {isRejected ? (
              <>
                <XCircle className="h-3 w-3" />
                Not approved
              </>
            ) : (
              <>
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#7661E2] opacity-60" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#624CD4]" />
                </span>
                In queue
              </>
            )}
          </span>
        </div>

        {/* Status heading */}
        <div className="mt-7 space-y-2">
          <h1 className="font-display text-xl font-semibold tracking-tight text-[#14151A] dark:text-[#EDEEF2]">
            {isRejected
              ? 'Access request declined'
              : `Hold tight, ${displayName.split(' ')[0]}`}
          </h1>
          <p className="text-[13px] leading-relaxed text-[#6B7280] dark:text-[#8E95A8]">
            {isRejected
              ? 'A workspace manager declined this access request. If you think this is a mistake, reach out to your NorthSync manager or sign in with a different Google account.'
              : "You're checked into the NorthSync Access Lounge. A manager will approve your account, assign your role, and connect you to the right company workspace shortly."}
          </p>
        </div>

        {/* Signed-in identity strip */}
        <div className="mt-6 flex items-center gap-3 rounded-xl border border-[#ECEEF2] bg-[#FAFAFB] px-3.5 py-3 dark:border-[#1F222C] dark:bg-[#0D0E12]">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EAE6FD] text-xs font-semibold text-[#4F3BB8] dark:bg-[#7661E2]/25 dark:text-[#CFC6FD]">
            {initials || 'NS'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-[#14151A] dark:text-[#EDEEF2]">{displayName}</p>
            <p className="truncate text-[11px] text-[#8A909E]">{authUser?.email}</p>
          </div>
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#8A909E]" />
        </div>

        {/* Progress steps */}
        {!isRejected && (
          <div className="mt-6 space-y-2.5 border-y border-[#F1F2F6] py-4 dark:border-[#1B1D24]">
            <div className="flex items-center gap-3 text-xs">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <Check className="h-3 w-3" />
              </span>
              <span className="text-[#14151A] dark:text-[#EDEEF2]">Google account verified</span>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#F4F2FE] text-[#624CD4] dark:bg-[#7661E2]/20 dark:text-[#B7A9FA]">
                <Clock className="h-3 w-3" />
              </span>
              <span className="font-medium text-[#14151A] dark:text-[#EDEEF2]">
                Waiting for manager approval &amp; role assignment
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#F1F2F6] text-[#9AA2B5] dark:bg-[#1A1D26]">
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
              </span>
              <span className="text-[#8A909E]">Workspace unlocks automatically once approved</span>
            </div>
          </div>
        )}

        {/* Optional note to manager */}
        {!isRejected && (
          <form onSubmit={handleSubmitNote} className="mt-5 space-y-2.5">
            <label className="block space-y-1.5">
              <span className="text-[11px] font-medium text-[#6B7280] dark:text-[#8E95A8]">
                Note for your manager (optional)
              </span>
              <textarea
                rows={2}
                maxLength={280}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. I'm the CA for VSE Capitals"
                className="w-full resize-none rounded-xl border border-[#ECEEF2] bg-[#FAFAFB] px-3 py-2 text-xs text-[#14151A] placeholder:text-[#9AA2B5] focus:border-[#624CD4] focus:bg-white focus:outline-none dark:border-[#1F222C] dark:bg-[#0D0E12] dark:text-[#EDEEF2]"
              />
            </label>

            <div className="flex flex-wrap gap-1.5">
              {quickHints.map((hint) => (
                <button
                  key={hint}
                  type="button"
                  onClick={() => setNote(hint)}
                  className="rounded-md border border-[#ECEEF2] bg-white px-2 py-1 text-[10px] text-[#6B7280] transition-colors hover:border-[#C5C9DE] hover:text-[#14151A] dark:border-[#1F222C] dark:bg-[#15171E] dark:text-[#8E95A8] dark:hover:text-[#EDEEF2] cursor-pointer"
                >
                  {hint}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                {saved ? 'Note shared with managers' : ''}
              </span>
              <button
                type="submit"
                disabled={saving || !note.trim() || note.trim() === (myRequestNote || '').trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#14151A] px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40 dark:bg-[#EDEEF2] dark:text-[#0C0D10] cursor-pointer"
              >
                <Send className="h-3 w-3" />
                {saving ? 'Saving...' : myRequestNote ? 'Update note' : 'Send note'}
              </button>
            </div>
          </form>
        )}

        {/* Footer */}
        <div className="mt-6 flex items-center justify-between border-t border-[#F1F2F6] pt-4 text-[11px] dark:border-[#1B1D24]">
          <span className="text-[#8A909E]">Updates live — no need to refresh</span>
          <button
            type="button"
            onClick={signOutUser}
            className="inline-flex items-center gap-1.5 font-medium text-[#6B7280] hover:text-[#14151A] dark:text-[#8E95A8] dark:hover:text-[#EDEEF2] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </motion.div>
    </div>
  );
}
