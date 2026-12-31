// A browser tab cannot schedule a daily reminder, so the web build does not offer one.

export const remindersSupported = false;

export async function setReminder(
  _settings: { on: boolean; hour: number; minute: number },
  _message: { title: string; body: string },
): Promise<'on' | 'off' | 'denied'> {
  return 'off';
}
