/**
 * @file Protected Route Guard
 * @description Prevents protected pages from rendering while authentication is being verified
 * or when the user is unauthenticated, redirecting visitors to `/login`.
 * @module components/ProtectedRoute
 */

import { useAtomValue } from 'jotai';
import { Redirect } from 'wouter';
import { currentUserAtom, authLoadingAtom } from '../atoms/cryptoAlertsAtoms.js';

export default function ProtectedRoute({ children }) {
  const currentUser = useAtomValue(currentUserAtom);
  const authLoading = useAtomValue(authLoadingAtom);

  if (authLoading) {
    return (
      <div className="d-flex justify-content-center align-items-center min-vh-100">
        <div className="spinner-border text-primary" role="status">
          <span className="visually-hidden">Loading...</span>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <Redirect to="/login" />;
  }

  return children;
}
