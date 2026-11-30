import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AdminLayout } from './components/AdminLayout';
import { A01StaffLogin } from './pages/A01StaffLogin';
import { A03DaySheet } from './pages/A03DaySheet';
import { A05BlocksClosures } from './pages/A05BlocksClosures';
import { A06Courts } from './pages/A06Courts';
import { A07HoursSlots } from './pages/A07HoursSlots';
import { A08PricingRules } from './pages/A08PricingRules';
import { A09BookingRules } from './pages/A09BookingRules';
import { A10CancellationPolicy } from './pages/A10CancellationPolicy';
import { A11Memberships } from './pages/A11Memberships';
import { A12Payments } from './pages/A12Payments';
import { A13Reports } from './pages/A13Reports';
import { A14Staff } from './pages/A14Staff';
import { A15ClubProfile } from './pages/A15ClubProfile';
import { A16PlatformAdmin } from './pages/A16PlatformAdmin';
import { getClubToken } from './lib/api';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const token = getClubToken();
  const location = useLocation();

  if (!token) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
};

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          {/* Public Authentication Route */}
          <Route path="/login" element={<A01StaffLogin />} />

          {/* Protected Club Operations Routes */}
          <Route
            element={
              <ProtectedRoute>
                <AdminLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/day-sheet" element={<A03DaySheet />} />
            <Route path="/blocks" element={<A05BlocksClosures />} />
            <Route path="/courts" element={<A06Courts />} />
            <Route path="/hours" element={<A07HoursSlots />} />
            <Route path="/pricing" element={<A08PricingRules />} />
            <Route path="/booking-rules" element={<A09BookingRules />} />
            <Route path="/cancellation" element={<A10CancellationPolicy />} />
            <Route path="/memberships" element={<A11Memberships />} />
            <Route path="/payments" element={<A12Payments />} />
            <Route path="/reports" element={<A13Reports />} />
            <Route path="/staff" element={<A14Staff />} />
            <Route path="/profile" element={<A15ClubProfile />} />
            <Route path="/platform-admin" element={<A16PlatformAdmin />} />
          </Route>

          {/* Default Route */}
          <Route
            path="*"
            element={
              getClubToken() ? (
                <Navigate to="/courts" replace />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
};
