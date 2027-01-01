import type { RefObject } from 'react';
import type { HostInstance } from 'react-native';

/** The web build shares words and a link; pictures are made in the phone apps. */
export const canShareImages = false;

export async function shareViewAsImage(_view: RefObject<HostInstance | null>, _width: number, _height: number): Promise<boolean> {
  return false;
}
