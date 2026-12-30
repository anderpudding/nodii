import * as Sentry from '@sentry/react';
import { configurePseudoLocale } from './lib/pseudo-locale';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ErrorBoundary } from './app/ErrorBoundary';
import { startErrorReporting } from './lib/error-reporting';
import 'pretendard/dist/web/variable/pretendardvariable.css';
import './index.css';

void startErrorReporting();
configurePseudoLocale();

const root = document.getElementById('root');
if (!root) throw new Error('#root element not found');

createRoot(root, {
  onUncaughtError: Sentry.reactErrorHandler(),
  onCaughtError: Sentry.reactErrorHandler(),
  onRecoverableError: Sentry.reactErrorHandler(),
}).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
