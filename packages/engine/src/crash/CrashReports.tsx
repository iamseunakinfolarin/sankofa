import { useEffect } from 'react';
import { useApp } from '../config/app';
import { useAgeBand } from '../device/age';
import { startCrashReports } from './crash';

/** Starts crash reports once the reader is known to be 13 or over. In kid-safe mode nothing starts. Draws nothing. */
export function CrashReports() {
  const app = useApp();
  const [band] = useAgeBand();
  const dsn = app.crashReports.dsn;
  useEffect(() => {
    if (band === '13_plus' && dsn) startCrashReports(dsn);
  }, [band, dsn]);
  return null;
}
