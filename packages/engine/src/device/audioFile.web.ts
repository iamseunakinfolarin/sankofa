/** In a browser the recording is played from its address; the browser keeps its own copy. */
export async function localAudio(url: string, _key: string): Promise<string> {
  return url;
}
