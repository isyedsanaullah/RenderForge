import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { BrandMark } from '../components/BrandMark';
import { ApiError, apiFetch } from '../lib/api';

export function TwoFactorPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [useRecovery, setUseRecovery] = useState(false);
  const [token, setToken] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/auth/totp', {
        method: 'POST',
        body: JSON.stringify(
          useRecovery ? { recoveryCode: token.trim() } : { code: token.trim() }
        ),
      });
      await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Verification failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#050507] px-4">
      <div className="w-full max-w-md rounded-2xl border border-[#24242E] bg-[#0E0E12] p-8 shadow-2xl">
        <div className="mb-6 flex items-center gap-3">
          <BrandMark className="h-10 w-10" />
          <div>
            <h1 className="text-lg font-semibold text-white">Two-Factor Verification</h1>
            <p className="text-xs text-zinc-400">
              {useRecovery
                ? 'Enter one of your single-use backup recovery codes'
                : 'Enter the 6-digit code from your authenticator app'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="totp-input" className="block text-xs font-medium text-zinc-300">
              {useRecovery ? 'Recovery Code' : 'Authenticator Code'}
            </label>
            <input
              id="totp-input"
              type="text"
              autoFocus
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder={useRecovery ? 'XXXX-XXXX-XXXX' : '123456'}
              className="mt-1.5 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-sm tracking-widest text-white focus:border-[#CF0E21] focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-lg border border-red-900/60 bg-red-950/50 px-3 py-2 text-xs text-red-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || token.trim().length === 0}
            className="w-full rounded-lg bg-[#CF0E21] px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-600 disabled:opacity-50"
          >
            {submitting ? 'Verifying...' : 'Verify & Unlock Panel'}
          </button>
        </form>

        <div className="mt-4 flex items-center justify-between text-xs text-zinc-400">
          <button
            type="button"
            onClick={() => {
              setUseRecovery((prev) => !prev);
              setToken('');
              setError(null);
            }}
            className="hover:text-white"
          >
            {useRecovery ? 'Use 6-digit authenticator code instead' : 'Use a recovery code'}
          </button>
          <button type="button" onClick={() => navigate('/login')} className="hover:text-white">
            Back to login
          </button>
        </div>
      </div>
    </div>
  );
}
