import { useState, type FormEvent } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { ApiError, apiFetch } from '../lib/api';

interface ReauthModalProps {
  open: boolean;
  onSuccess: () => void;
  onCancel: () => void;
}

export function ReauthModal({ open, onSuccess, onCancel }: ReauthModalProps) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/auth/reauth', {
        method: 'POST',
        body: JSON.stringify({ code: code.trim() }),
      });
      setCode('');
      onSuccess();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Verification failed');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reauth-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[#24242E] bg-[#0E0E12] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#CF0E21]/15 text-[#CF0E21]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 id="reauth-title" className="text-base font-semibold text-white">
                Confirm 2FA to Continue
              </h2>
              <p className="text-xs text-zinc-400">
                Sensitive actions require a fresh 6-digit authenticator code.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="reauth-code" className="block text-xs font-medium text-zinc-300">
              6-digit Authenticator Code
            </label>
            <input
              id="reauth-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456"
              className="mt-1.5 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-sm tracking-widest text-white placeholder-zinc-600 focus:border-[#CF0E21] focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-lg border border-red-900/60 bg-red-950/50 px-3 py-2 text-xs text-red-300">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-[#24242E] px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || code.trim().length < 6}
              className="rounded-lg bg-[#CF0E21] px-4 py-2 text-xs font-semibold text-white hover:bg-red-600 disabled:opacity-50"
            >
              {submitting ? 'Verifying...' : 'Verify & Retry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
