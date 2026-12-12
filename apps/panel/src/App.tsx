import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router';
import { ReauthModal } from './components/ReauthModal';
import { ShellLayout } from './components/ShellLayout';
import { apiFetch, registerApiHandlers } from './lib/api';
import { AuditPage } from './pages/AuditPage';
import { BillingPage } from './pages/BillingPage';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { NewShopPage } from './pages/NewShopPage';
import { PlansPage } from './pages/PlansPage';
import { PrintQAgentsPage } from './pages/PrintQAgentsPage';
import { ReceiptPage } from './pages/ReceiptPage';
import { ShopDetailPage } from './pages/ShopDetailPage';
import { ShopsPage } from './pages/ShopsPage';
import { TwoFactorPage } from './pages/TwoFactorPage';

interface MeResponse {
  admin: { id: string; email: string };
  totpVerifiedAt: string;
  expiresAt: string;
}

function ProtectedShell() {
  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => apiFetch<MeResponse>('/api/auth/me'),
    retry: false,
  });

  if (meQuery.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050507] text-sm text-zinc-400">
        Checking session...
      </div>
    );
  }

  if (meQuery.isError || !meQuery.data) {
    return <Navigate to="/login" replace />;
  }

  return <ShellLayout adminEmail={meQuery.data.admin.email} />;
}

function ProtectedStandaloneReceipt() {
  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => apiFetch<MeResponse>('/api/auth/me'),
    retry: false,
  });

  if (meQuery.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050507] text-sm text-zinc-400">
        Checking session...
      </div>
    );
  }

  if (meQuery.isError || !meQuery.data) {
    return <Navigate to="/login" replace />;
  }

  return <ReceiptPage />;
}

function RouterWithInterceptor() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [reauthOpen, setReauthOpen] = useState(false);
  const resolverRef = useRef<((confirmed: boolean) => void) | null>(null);

  const requestReauth = useCallback(() => {
    setReauthOpen(true);
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
    });
  }, []);

  useEffect(() => {
    return registerApiHandlers({
      onUnauthorized: () => {
        queryClient.removeQueries({ queryKey: ['auth', 'me'] });
        navigate('/login', { replace: true });
      },
      onReauthRequired: requestReauth,
    });
  }, [navigate, queryClient, requestReauth]);

  return (
    <>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/2fa" element={<TwoFactorPage />} />
        <Route path="/receipts/:id" element={<ProtectedStandaloneReceipt />} />
        <Route element={<ProtectedShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="shops" element={<ShopsPage />} />
          <Route path="shops/new" element={<NewShopPage />} />
          <Route path="shops/:id" element={<ShopDetailPage />} />
          <Route path="billing" element={<BillingPage />} />
          <Route path="plans" element={<PlansPage />} />
          <Route path="printq-agents" element={<PrintQAgentsPage />} />
          <Route path="audit" element={<AuditPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <ReauthModal
        open={reauthOpen}
        onSuccess={() => {
          setReauthOpen(false);
          resolverRef.current?.(true);
          resolverRef.current = null;
        }}
        onCancel={() => {
          setReauthOpen(false);
          resolverRef.current?.(false);
          resolverRef.current = null;
        }}
      />
    </>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <RouterWithInterceptor />
    </BrowserRouter>
  );
}
