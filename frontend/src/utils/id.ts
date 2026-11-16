const PB_ID_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const PB_ID_LENGTH = 15;

/**
 * Generates a deterministic/client-side 15-character lowercase alphanumeric
 * PocketBase record ID (`^[a-z0-9]{15}$`) for idempotent offline creation.
 */
export function generatePbId(): string {
  const randomBytes = new Uint8Array(PB_ID_LENGTH);
  crypto.getRandomValues(randomBytes);

  let id = '';
  for (let i = 0; i < PB_ID_LENGTH; i++) {
    const byte = randomBytes[i] ?? 0;
    id += PB_ID_ALPHABET[byte % PB_ID_ALPHABET.length] ?? 'a';
  }
  return id;
}

/**
 * Generates a deterministic 15-character PocketBase ID from a stable seed string
 * so idempotent default taxonomy seeding across devices converges on the same IDs.
 */
export async function generateDeterministicPbId(seed: string): Promise<string> {
  const encoded = new TextEncoder().encode(seed);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', encoded));
  let id = '';
  for (let i = 0; i < PB_ID_LENGTH; i += 1) {
    const byte = digest[i] ?? 0;
    id += PB_ID_ALPHABET[byte % PB_ID_ALPHABET.length] ?? 'a';
  }
  return id;
}
