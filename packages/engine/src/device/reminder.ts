import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

// The one optional daily reminder. The phone schedules it for itself: nothing is
// sent to a server, no push token is requested and no identifier is created.

export const remindersSupported = true;

const CHANNEL = 'daily';

/**
 * Turns the daily reminder on at a time of day, or off. Returns 'denied' when
 * the reader has not allowed notifications for the app.
 */
export async function setReminder(
  settings: { on: boolean; hour: number; minute: number },
  message: { title: string; body: string },
): Promise<'on' | 'off' | 'denied'> {
  // The reminder is the only notification this app schedules.
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!settings.on) return 'off';

  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) return 'denied';

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Daily reminder',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  await Notifications.scheduleNotificationAsync({
    content: { title: message.title, body: message.body },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: settings.hour, minute: settings.minute, channelId: CHANNEL },
  });
  return 'on';
}
