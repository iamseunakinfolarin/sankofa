import { AppRoot } from '@prime-sphere/engine';
import { app } from '../sankofa.config';

export default function RootLayout() {
  return <AppRoot app={app} />;
}
