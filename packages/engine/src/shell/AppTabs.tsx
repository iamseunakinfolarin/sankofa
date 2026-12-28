import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp, type TabName } from '../config/app';
import { ProfileButton } from './ProfileButton';

const TABS: { name: TabName; title: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { name: 'today', title: 'Today', icon: 'sunny-outline' },
  { name: 'shorts', title: 'Shorts', icon: 'play-circle-outline' },
  { name: 'stories', title: 'Stories', icon: 'book-outline' },
  { name: 'explore', title: 'Explore', icon: 'compass-outline' },
];

/** The four tabs. Shorts is dark; the other tabs are light, and so is the tab bar under them. */
export function AppTabs() {
  const app = useApp();
  const { dark, light, fonts } = app.theme;
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={({ route }) => {
        const palette = route.name === 'shorts' ? dark : light;
        return {
          headerShown: route.name !== 'shorts',
          headerStyle: { backgroundColor: light.background },
          headerShadowVisible: false,
          headerTitleStyle: { fontFamily: fonts.display, fontSize: 22, color: light.accent },
          headerTitleAlign: 'left' as const,
          headerRight: () => <ProfileButton color={light.accent} />,
          headerRightContainerStyle: { paddingRight: 8 },
          sceneStyle: { backgroundColor: palette.background },
          tabBarStyle: {
            backgroundColor: palette.background,
            borderTopColor: palette.border,
            height: 56 + insets.bottom,
            paddingBottom: insets.bottom,
          },
          tabBarActiveTintColor: palette.accent,
          tabBarInactiveTintColor: palette.textMuted,
          tabBarLabelStyle: { fontFamily: fonts.ui, fontSize: 10, lineHeight: 12 },
        };
      }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarIcon: ({ color, size }) => <Ionicons name={tab.icon} size={Math.min(size, 24)} color={typeof color === 'string' ? color : undefined} />,
          }}
        />
      ))}
    </Tabs>
  );
}
