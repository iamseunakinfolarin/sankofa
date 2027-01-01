/** Browsers have no install, so no install referrer. */
export async function installReferrer(): Promise<string> {
  return '';
}
