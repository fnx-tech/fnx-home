/** The fingerprint of a file as 64 lowercase hex characters, computed with the browser's own `crypto.subtle`. */
export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** True when the bytes have exactly the fingerprint `store.json` lists. */
export async function matchesFingerprint(bytes: ArrayBuffer, expected: string): Promise<boolean> {
  return (await sha256Hex(bytes)) === expected;
}
