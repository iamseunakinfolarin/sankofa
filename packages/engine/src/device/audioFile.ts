import { Directory, File, Paths } from 'expo-file-system';

/**
 * Returns a copy of a recording kept on this device, downloading it the first time.
 * A recording that has been played once therefore plays again with no connection.
 * Throws when it is not on the device and cannot be downloaded.
 */
export async function localAudio(url: string, key: string): Promise<string> {
  const folder = new Directory(Paths.document, 'audio');
  if (!folder.exists) folder.create({ intermediates: true, idempotent: true });
  // Keys contain a hash of the file, so a changed recording gets a new name.
  const file = new File(folder, key.replace(/[^A-Za-z0-9.]+/g, '_'));
  if (file.exists) return file.uri;
  return (await File.downloadFileAsync(url, file)).uri;
}
