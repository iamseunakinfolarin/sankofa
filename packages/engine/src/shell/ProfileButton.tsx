import { Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

export function ProfileButton({ color }: { color: string }) {
  const router = useRouter();
  return (
    <Pressable
      onPress={() => router.push('/profile')}
      hitSlop={10}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
      accessibilityRole="button"
      accessibilityLabel="Profile"
    >
      <Ionicons name="person-circle-outline" size={30} color={color} />
    </Pressable>
  );
}
