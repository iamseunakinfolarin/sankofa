import { Redirect } from 'expo-router';
import { app } from '../sankofa.config';

export default function Index() {
  return <Redirect href={`/${app.initialTab}`} />;
}
