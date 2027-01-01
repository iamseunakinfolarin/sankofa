import type { RefObject } from 'react';
import type { HostInstance } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';

/** True where a picture can be made on the device and handed to the share sheet. */
export const canShareImages = true;

/** Draws the view into a picture file on the phone and opens the share sheet with it. Nothing is uploaded. */
export async function shareViewAsImage(view: RefObject<HostInstance | null>, width: number, height: number): Promise<boolean> {
  try {
    if (!(await Sharing.isAvailableAsync())) return false;
    const uri = await captureRef(view, { format: 'png', quality: 1, width, height, result: 'tmpfile' });
    await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png' });
    return true;
  } catch {
    return false;
  }
}
