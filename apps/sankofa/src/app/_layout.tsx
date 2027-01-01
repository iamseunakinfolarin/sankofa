import { AppRoot } from '@prime-sphere/engine';

// Shown in place of a screen that broke.
export { ErrorBoundary } from '@prime-sphere/engine';
import { app } from '../sankofa.config';

export default function RootLayout() {
  return <AppRoot app={app} />;
}
