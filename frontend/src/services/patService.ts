import { getActiveExportableMasterKey } from '@/crypto/e2ee';
import type { GlassSelectOption } from '@/components/ui/GlassSelect.vue';
import { pb } from '@/services/pocketbase';
import type {
  McpCredentialBundle,
  PatScope,
  PersonalAccessTokenRecord,
} from '@/types/models';

export const PAT_SCOPE_OPTIONS: ReadonlyArray<GlassSelectOption<PatScope>> = [
  { value: 'read_only', label: 'Sola Lettura (Read-Only)' },
  { value: 'read_write', label: 'Lettura & Scrittura (Read-Write)' },
];

export const PAT_EXPIRY_OPTIONS: ReadonlyArray<
  GlassSelectOption<'30' | '90' | '365' | 'never'>
> = [
  { value: '30', label: '30 giorni' },
  { value: '90', label: '90 giorni' },
  { value: '365', label: '365 giorni' },
  { value: 'never', label: 'Nessuna scadenza' },
];

export function formatPatShortDate(iso?: string): string {
  if (!iso) return 'Mai';
  const dt = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T'));
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function downloadMcpBundleFile(result: CreatePatResult): void {
  const json = JSON.stringify(result.bundle, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const slug =
    result.record.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'client';
  a.href = url;
  a.download = `pocketexpense-mcp-bundle-${slug}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export interface CreatePatInput {
  userId: string;
  userEmail: string;
  name: string;
  scope: PatScope;
  expiresInDays: number | null;
  cryptoSalt: string;
  e2eeVerifier: string;
}

export interface CreatePatResult {
  record: PersonalAccessTokenRecord;
  rawToken: string;
  bundle: McpCredentialBundle;
}

function bytesToHexLower(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += (bytes[i] ?? 0).toString(16).padStart(2, '0');
  }
  return out;
}

export function generateRawPatToken(): string {
  const randomBytes = new Uint8Array(24);
  crypto.getRandomValues(randomBytes);
  return `pke_pat_${bytesToHexLower(randomBytes)}`;
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return bytesToHexLower(new Uint8Array(digest));
}

function resolvePocketBaseUrl(): string {
  const configured = pb.baseURL?.trim() ?? '';
  if (configured.startsWith('http://') || configured.startsWith('https://')) {
    return configured.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return 'http://127.0.0.1:8090';
}

export async function listPersonalAccessTokens(
  userId: string,
): Promise<PersonalAccessTokenRecord[]> {
  return pb.collection('personal_access_tokens').getFullList<PersonalAccessTokenRecord>({
    filter: pb.filter('user = {:uid} && revoked = false', { uid: userId }),
    sort: '-created',
  });
}

export async function createPersonalAccessToken(
  input: CreatePatInput,
): Promise<CreatePatResult> {
  const cleanName = input.name.trim();
  if (!cleanName) {
    throw new Error('Inserisci un nome identificativo per il token.');
  }

  const masterVaultKey = await getActiveExportableMasterKey(input.userId);
  if (!masterVaultKey) {
    throw new Error(
      'Chiave master del vault non presente in memoria. Conferma prima la passphrase del vault.',
    );
  }

  const rawToken = generateRawPatToken();
  const tokenHash = await sha256Hex(rawToken);
  const tokenPrefix = rawToken.slice(0, 14);
  const expiresAtIso =
    input.expiresInDays && input.expiresInDays > 0
      ? new Date(Date.now() + input.expiresInDays * 86_400_000).toISOString()
      : '';

  const record = await pb
    .collection('personal_access_tokens')
    .create<PersonalAccessTokenRecord>({
      user: input.userId,
      name: cleanName,
      token_hash: tokenHash,
      token_prefix: tokenPrefix,
      scope: input.scope,
      expires_at: expiresAtIso,
      revoked: false,
    });

  const bundle: McpCredentialBundle = {
    schema_version: 1,
    generated_at: new Date().toISOString(),
    pocketbase_url: resolvePocketBaseUrl(),
    user_id: input.userId,
    user_email: input.userEmail,
    auth: {
      type: 'personal_access_token',
      token: rawToken,
      token_prefix: tokenPrefix,
      scope: input.scope,
      expires_at: expiresAtIso || null,
    },
    zero_knowledge_vault: {
      cipher: 'AES-256-GCM',
      cipher_prefix: 'enc:v1:',
      vault_key: masterVaultKey,
      crypto_salt: input.cryptoSalt,
      e2ee_verifier: input.e2eeVerifier,
    },
  };

  return { record, rawToken, bundle };
}

export async function revokePersonalAccessToken(tokenId: string): Promise<void> {
  await pb.collection('personal_access_tokens').update(tokenId, {
    revoked: true,
  });
}
