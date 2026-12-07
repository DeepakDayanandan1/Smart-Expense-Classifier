import React from 'react';
import Dashboard from './pages/Dashboard';
import CookieConsent from './components/CookieConsent';
import ErrorBoundary from './components/ErrorBoundary';

export default function App() {
  return (
    <ErrorBoundary>
      <Dashboard />
      <CookieConsent />
    </ErrorBoundary>
  );
}
