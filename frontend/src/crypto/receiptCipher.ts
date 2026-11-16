import { toOwnedBuffer } from '@/crypto/vaultKey';

const RECEIPT_MAGIC = 'PKE2EE01';
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function inferMimeFromFileName(name: string, fallbackMime?: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return fallbackMime || 'image/jpeg';
}

export async function encryptReceiptBlob(
  blob: Blob,
  key: CryptoKey,
  fileName?: string,
): Promise<Blob> {
  const plainBuf = await blob.arrayBuffer();
  const safeMime = blob.type || 'image/jpeg';
  const safeName = (fileName || 'ricevuta').slice(0, 120);

  const metaBytes = textEncoder.encode(JSON.stringify({ mime: safeMime, name: safeName }));
  const magicBytes = textEncoder.encode(RECEIPT_MAGIC);
  const iv = new Uint8Array(new ArrayBuffer(12));
  crypto.getRandomValues(iv);

  const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plainBuf);
  const cipherBytes = new Uint8Array(cipherBuf);

  const totalLen =
    magicBytes.byteLength + 2 + metaBytes.byteLength + iv.byteLength + cipherBytes.byteLength;
  const outBuf = new ArrayBuffer(totalLen);
  const out = new Uint8Array(outBuf);
  const view = new DataView(outBuf);

  let offset = 0;
  out.set(magicBytes, offset);
  offset += magicBytes.byteLength;
  view.setUint16(offset, metaBytes.byteLength, false);
  offset += 2;
  out.set(metaBytes, offset);
  offset += metaBytes.byteLength;
  out.set(iv, offset);
  offset += iv.byteLength;
  out.set(cipherBytes, offset);

  return new Blob([outBuf], { type: 'application/octet-stream' });
}

export async function decryptReceiptBuffer(
  buffer: ArrayBuffer,
  key: CryptoKey,
  fallbackMime?: string,
  fallbackName?: string,
): Promise<{ blob: Blob; isPdf: boolean; fileName: string }> {
  const bytes = new Uint8Array(buffer);

  if (bytes.byteLength >= RECEIPT_MAGIC.length + 2 + 12) {
    const headerMagic = textDecoder.decode(bytes.subarray(0, RECEIPT_MAGIC.length));
    if (headerMagic === RECEIPT_MAGIC) {
      const view = new DataView(buffer);
      const metaLen = view.getUint16(RECEIPT_MAGIC.length, false);
      const metaStart = RECEIPT_MAGIC.length + 2;
      const ivStart = metaStart + metaLen;
      const cipherStart = ivStart + 12;

      if (cipherStart <= bytes.byteLength) {
        const meta = JSON.parse(textDecoder.decode(bytes.subarray(metaStart, ivStart))) as {
          mime?: string;
          name?: string;
        };
        const iv = new Uint8Array(toOwnedBuffer(bytes.subarray(ivStart, cipherStart)));
        const plainBuf = await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv },
          key,
          toOwnedBuffer(bytes.subarray(cipherStart)),
        );

        const resolvedName = meta.name || fallbackName || 'ricevuta';
        const resolvedMime = inferMimeFromFileName(resolvedName, meta.mime || fallbackMime);
        return {
          blob: new Blob([plainBuf], { type: resolvedMime }),
          isPdf: resolvedMime === 'application/pdf' || resolvedName.toLowerCase().endsWith('.pdf'),
          fileName: resolvedName,
        };
      }
    }
  }

  const resolvedName = fallbackName || 'ricevuta';
  const resolvedMime = inferMimeFromFileName(resolvedName, fallbackMime);
  return {
    blob: new Blob([buffer], { type: resolvedMime }),
    isPdf: resolvedMime === 'application/pdf' || resolvedName.toLowerCase().endsWith('.pdf'),
    fileName: resolvedName,
  };
}
