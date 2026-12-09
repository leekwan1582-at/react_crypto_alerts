/**
 * @file Root React Application & Wouter Router
 * @description Defines client-side routes using Wouter (`<Switch>`, `<Route>`),
 * bootstraps user authentication session via `GET /api/auth/me`, enforces route
 * protection via `ProtectedRoute`, and maintains the global SSE stream.
 * @module App
 */

import { useEffect } from 'react';
import { useAtom } from 'jotai';
import { Switch, Route, Link, Redirect, useLocation } from 'wouter';
import { currentUserAtom, authLoadingAtom } from './atoms/cryptoAlertsAtoms.js';
import { fetchCurrentUser } from './api/cryptoAlertsApi.js';
import useRealtimeStream from './hooks/useRealtimeStream.js';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import ReportPrintPage from './pages/ReportPrintPage.jsx';
import ApiDocsPage from './pages/ApiDocsPage.jsx';
import BacktestPage from './pages/BacktestPage.jsx';
import StrategyPage from './pages/StrategyPage.jsx';
import AdminIndicatorsPage from './pages/AdminIndicatorsPage.jsx';

export default function App() {
  const [currentUser, setCurrentUser] = useAtom(currentUserAtom);
  const [authLoading, setAuthLoading] = useAtom(authLoadingAtom);
  const [, setLocation] = useLocation();

  // Keep Real-Time SSE stream active globally across all authenticated pages
  useRealtimeStream({
    enabled: Boolean(currentUser) && !authLoading,
  });

  useEffect(() => {
    const controller = new AbortController();
    let isCancelled = false;

    async function verifySession() {
      setAuthLoading(true);
      try {
        const res = await fetchCurrentUser(controller.signal);
        if (!isCancelled) {
          setCurrentUser(res?.user ?? null);
        }
      } catch {
        if (!isCancelled) {
          setCurrentUser(null);
        }
      } finally {
        if (!isCancelled) {
          setAuthLoading(false);
        }
      }
    }

    verifySession();
    return () => {
      isCancelled = true;
      controller.abort();
    };
  }, [setCurrentUser, setAuthLoading]);

  // Clear session and redirect to /login on centralized 401 responses
  useEffect(() => {
    function handleUnauthorized() {
      setCurrentUser(null);
      setLocation('/login');
    }
    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('auth:unauthorized', handleUnauthorized);
    };
  }, [setCurrentUser, setLocation]);

  return (
    <div className="min-vh-100 d-flex flex-column">
      <ErrorBoundary>
        <Switch>
          <Route path="/login">
            {!authLoading && currentUser ? <Redirect to="/" /> : <LoginPage />}
          </Route>
          <Route path="/register">
            {!authLoading && currentUser ? <Redirect to="/" /> : <RegisterPage />}
          </Route>
          <Route path="/api-docs" component={ApiDocsPage} />
          <Route path="/reports/:id/print" component={ReportPrintPage} />
          <Route path="/profile">
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          </Route>
          <Route path="/backtest">
            <ProtectedRoute>
              <BacktestPage />
            </ProtectedRoute>
          </Route>
          <Route path="/strategy">
            <ProtectedRoute>
              <StrategyPage />
            </ProtectedRoute>
          </Route>
          <Route path="/strategy/:id">
            <ProtectedRoute>
              <StrategyPage />
            </ProtectedRoute>
          </Route>
          <Route path="/admin/indicators">
            <ProtectedRoute>
              <AdminIndicatorsPage />
            </ProtectedRoute>
          </Route>
          <Route path="/">
            <ProtectedRoute>
              <DashboardPage />
            </ProtectedRoute>
          </Route>
          <Route>
            <div className="container py-5 text-center">
              <h2 className="fw-bold">404 — Page Not Found</h2>
              <p className="text-secondary">
                The requested CryptoAlert SG page could not be found.
              </p>
              <Link href="/" className="btn btn-primary btn-sm">
                Return to Dashboard
              </Link>
            </div>
          </Route>
        </Switch>
      </ErrorBoundary>
    </div>
  );
}
