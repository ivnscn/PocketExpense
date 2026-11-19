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

  async function updateTransaction(
    id: string,
    input: {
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
    },
  ): Promise<Transaction | null> {
    const existing = await db.transactions.get(id);
    if (!existing) return null;

    const safeAmount = validatePositiveCents(input.amountCents);
    const nowIso = new Date().toISOString();
    const dateIso = input.dateIso || existing.date || nowIso;
    const localReceiptMarker = input.receiptBlob
      ? input.receiptFileName?.trim() ||
        (input.receiptBlob.type === 'application/pdf' ? 'ricevuta_locale.pdf' : 'ricevuta_locale.jpg')
      : existing.receipt;

    const normalizedExpenseType = input.type === 'transfer' ? '' : (input.expenseType ?? '');
    const normalizedTags =
      input.type === 'transfer' ? [] : Array.from(new Set((input.tags ?? []).filter(Boolean)));

    const updated: Transaction = {
      ...existing,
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
      updated: nowIso,
    };

    await db.transactions.put(updated);
    await syncEngine.enqueueMutation({
      id: existing.id,
      collection: 'transactions',
      operation: 'update',
      payload: {
        account: updated.account,
        to_account: updated.to_account,
        category: updated.category,
        type: updated.type,
        expense_type: updated.expense_type ?? '',
        tags: updated.tags ?? [],
        amount: updated.amount,
        date: updated.date,
        note: updated.note,
        foreign_amount_cents: updated.foreign_amount_cents ?? 0,
        foreign_currency: updated.foreign_currency ?? '',
      },
      receiptBlob: input.receiptBlob,
    });

    await deps.loadFromDexie();
    return updated;
  }

  async function duplicateTransaction(id: string): Promise<Transaction | null> {
    const existing =
      deps.transactions.value.find((t) => t.id === id) ?? (await db.transactions.get(id));
    if (!existing) return null;

    return createTransaction({
      account: existing.account,
      to_account: existing.to_account,
      category: existing.category,
      type: existing.type,
      expenseType: existing.expense_type ?? '',
      tags: existing.tags ?? [],
      amountCents: existing.amount,
      dateIso: new Date().toISOString(),
      note: existing.note,
    });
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

  async function softDeleteTransactions(ids: string[]): Promise<number> {
    const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
    if (uniqueIds.length === 0) return 0;

    const deletedAt = new Date().toISOString();
    let deletedCount = 0;

    for (const id of uniqueIds) {
      const existing = await db.transactions.get(id);
      if (!existing || existing.deleted_at) continue;
      await db.transactions.put({ ...existing, deleted_at: deletedAt, updated: deletedAt });
      await syncEngine.enqueueMutation({
        id,
        collection: 'transactions',
        operation: 'update',
        payload: { deleted_at: deletedAt },
      });
      deletedCount += 1;
    }

    if (deletedCount > 0) await deps.loadFromDexie();
    return deletedCount;
  }

  async function softDeleteTransaction(id: string): Promise<void> {
    await softDeleteTransactions([id]);
  }

  return {
    createTransaction,
    updateTransaction,
    duplicateTransaction,
    getReceiptPreviewSource,
    softDeleteTransactions,
    softDeleteTransaction,
  };
}
