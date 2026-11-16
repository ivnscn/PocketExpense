import type { Ref } from 'vue';
import { decryptReceiptBuffer, getActiveVaultKey, restoreVaultKey } from '@/crypto/e2ee';
import { db } from '@/db/dexie';
import { validatePositiveCents } from '@/domain/validation';
import { pb } from '@/services/pocketbase';
import { syncEngine } from '@/services/syncEngine';
import type { Transaction, TransactionType } from '@/types/models';
import { generatePbId } from '@/utils/id';

export function createTransactionActions(deps: {
  transactions: Ref<Transaction[]>;
  loadFromDexie: () => Promise<void>;
}) {
  async function createTransaction(input: {
    account: string;
    to_account?: string;
    category?: string;
    type: TransactionType;
    expenseType?: string;
    tags?: string[];
    amountCents: number;
    dateIso?: string;
    note?: string;
    receiptBlob?: Blob;
    receiptFileName?: string;
  }): Promise<Transaction> {
    const uid = pb.authStore.record?.id;
    if (!uid) throw new Error('Utente non autenticato');

    const safeAmount = validatePositiveCents(input.amountCents);
    const id = generatePbId();
    const nowIso = new Date().toISOString();
    const dateIso = input.dateIso || nowIso;

    const localReceiptMarker = input.receiptBlob
      ? input.receiptFileName?.trim() ||
        (input.receiptBlob.type === 'application/pdf' ? 'ricevuta_locale.pdf' : 'ricevuta_locale.jpg')
      : '';

    const normalizedExpenseType = input.type === 'transfer' ? '' : (input.expenseType ?? '');
    const normalizedTags =
      input.type === 'transfer' ? [] : Array.from(new Set((input.tags ?? []).filter(Boolean)));

    const record: Transaction = {
      id,
      user: uid,
      account: input.account,
      to_account: input.type === 'transfer' ? (input.to_account ?? '') : '',
      category: input.type === 'transfer' ? '' : (input.category ?? ''),
      type: input.type,
      expense_type: normalizedExpenseType,
      tags: normalizedTags,
      amount: safeAmount,
      date: dateIso,
      note: (input.note ?? '').trim().slice(0, 240),
      receipt: localReceiptMarker,
      deleted_at: '',
      created: nowIso,
      updated: nowIso,
    };

    await db.transactions.put(record);
    await syncEngine.enqueueMutation({
      id,
      collection: 'transactions',
      operation: 'create',
      payload: {
        id: record.id,
        user: record.user,
        account: record.account,
        to_account: record.to_account,
        category: record.category,
        type: record.type,
        expense_type: record.expense_type ?? '',
        tags: record.tags ?? [],
        amount: record.amount,
        date: record.date,
        note: record.note,
        deleted_at: '',
      },
      receiptBlob: input.receiptBlob,
    });

    await deps.loadFromDexie();
    return record;
  }

  async function getReceiptPreviewSource(txId: string): Promise<{
    url: string;
    isPdf: boolean;
    fileName: string;
    revoke: boolean;
  }> {
    const tx = deps.transactions.value.find((t) => t.id === txId) ?? (await db.transactions.get(txId));
    const outboxEntries = await db.outbox.where('id').equals(txId).toArray();
    const pendingWithBlob = outboxEntries.find((entry) => entry.receiptBlob instanceof Blob);

    if (pendingWithBlob?.receiptBlob) {
      const blob = pendingWithBlob.receiptBlob;
      const isPdf = blob.type === 'application/pdf';
      const fileName =
        'name' in blob && typeof (blob as File).name === 'string' && (blob as File).name
          ? (blob as File).name
          : tx?.receipt || (isPdf ? 'ricevuta.pdf' : 'ricevuta.jpg');
      return { url: URL.createObjectURL(blob), isPdf, fileName, revoke: true };
    }

    if (!tx || !tx.receipt) {
      throw new Error('Nessuna ricevuta allegata a questo movimento.');
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new Error('Anteprima ricevuta protetta non disponibile offline.');
    }

    const vaultKey = getActiveVaultKey(tx.user) ?? (await restoreVaultKey(tx.user));
    if (!vaultKey) {
      throw new Error('Sblocca il vault E2EE per decifrare questa ricevuta.');
    }

    const token = await pb.files.getToken();
    const url = pb.files.getURL({ collectionName: 'transactions', ...tx }, tx.receipt, { token });
    if (!url) throw new Error('Impossibile generare il link protetto della ricevuta.');

    const response = await fetch(url);
    if (!response.ok) throw new Error('Impossibile scaricare la ricevuta cifrata dal server.');

    const decrypted = await decryptReceiptBuffer(
      await response.arrayBuffer(),
      vaultKey,
      response.headers.get('content-type') || undefined,
      tx.receipt,
    );
    return {
      url: URL.createObjectURL(decrypted.blob),
      isPdf: decrypted.isPdf,
      fileName: decrypted.fileName,
      revoke: true,
    };
  }

  async function softDeleteTransaction(id: string): Promise<void> {
    const existing = await db.transactions.get(id);
    if (!existing) return;

    const deletedAt = new Date().toISOString();
    await db.transactions.put({ ...existing, deleted_at: deletedAt, updated: deletedAt });
    await syncEngine.enqueueMutation({
      id,
      collection: 'transactions',
      operation: 'update',
      payload: { deleted_at: deletedAt },
    });
    await deps.loadFromDexie();
  }

  return {
    createTransaction,
    getReceiptPreviewSource,
    softDeleteTransaction,
  };
}
