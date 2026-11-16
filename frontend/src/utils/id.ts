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
