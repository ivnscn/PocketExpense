/**
 * Recurring rules execution & end-of-month clamping engine (server-side non-E2EE rules).
 */

function pad2(n) {
  return String(n).padStart(2, "0");
}

function extractYmd(raw) {
  const s = String(raw || "").trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "";
}

function isValidRecordId(id) {
  return typeof id === "string" && /^[a-z0-9]{15}$/.test(id);
}

function daysInMonth(year, month1To12) {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

function advanceNextRunDate(ymd, frequency, billingDay) {
  const parts = ymd.split("-");
  const year = Number.parseInt(parts[0], 10);
  const month = Number.parseInt(parts[1], 10);
  const day = Number.parseInt(parts[2], 10);

  if (frequency === "weekly") {
    const dt = new Date(Date.UTC(year, month - 1, day + 7));
    return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
  }

  const targetDay = billingDay >= 1 && billingDay <= 31 ? billingDay : day;

  if (frequency === "monthly" || frequency === "quarterly") {
    const step = frequency === "quarterly" ? 3 : 1;
    const totalMonths = year * 12 + (month - 1) + step;
    const nextYear = Math.floor(totalMonths / 12);
    const nextMonth = (totalMonths % 12) + 1;
    const clampedDay = Math.min(targetDay, daysInMonth(nextYear, nextMonth));
    return `${nextYear}-${pad2(nextMonth)}-${pad2(clampedDay)}`;
  }

  const nextYear = year + 1;
  const clampedDay = Math.min(targetDay, daysInMonth(nextYear, month));
  return `${nextYear}-${pad2(month)}-${pad2(clampedDay)}`;
}

function computeAccountAmountCents(originalAmountCents, originalCurrency, accountCurrency, exchangeRateMicros) {
  const orig = Math.trunc(originalAmountCents || 0);
  if (orig < 1) return 0;

  const fromCur = String(originalCurrency || "EUR").toUpperCase();
  const toCur = String(accountCurrency || "EUR").toUpperCase();
  if (fromCur === toCur) return orig;

  const rateMicros = exchangeRateMicros > 0 ? Math.trunc(exchangeRateMicros) : 1000000;
  return Math.max(1, Math.round((orig * rateMicros) / 1000000));
}

function buildDueFilter(opts, todayEnd) {
  let filter = "active = true && next_run_date <= {:todayEnd}";
  const params = { todayEnd };

  if (opts.userId) {
    filter += " && user = {:userId}";
    params.userId = opts.userId;
  }
  if (opts.ruleId) {
    filter += " && id = {:ruleId}";
    params.ruleId = opts.ruleId;
  }
  return { filter, params };
}

function processSingleRule(app, transactionsCol, rule, todayYmd, targetRuleId) {
  if (String(rule.getString("encrypted_payload") || "").trim() !== "") return null;
  if (!rule.getBool("auto_post") && targetRuleId !== rule.id) return null;

  let occurrenceDate = extractYmd(rule.getString("next_run_date"));
  if (!occurrenceDate) return null;

  let accountRecord = null;
  try {
    accountRecord = app.findRecordById("accounts", rule.getString("account"));
  } catch {
    app.logger().warn("Skipping recurring rule due to missing account", "ruleId", rule.id);
    return null;
  }

  if (accountRecord.getString("user") !== rule.getString("user")) {
    app.logger().warn("Skipping recurring rule due to owner mismatch", "ruleId", rule.id);
    return null;
  }

  const origCurrency = String(rule.getString("original_currency") || "EUR").toUpperCase();
  const accCurrency = String(accountRecord.getString("currency") || "EUR").toUpperCase();
  const origAmount = Math.trunc(rule.getInt("original_amount"));
  const rateMicros = Math.trunc(rule.getInt("exchange_rate_micros"));
  const frequency = String(rule.getString("frequency") || "monthly");
  const billingDay = Math.trunc(rule.getInt("billing_day"));
  const ruleName = String(rule.getString("name") || "").trim();
  const ruleNote = String(rule.getString("note") || "").trim();

  if (origAmount < 1) return null;

  const createdIds = [];
  let cycles = 0;
  let ruleAdvanced = false;

  while (occurrenceDate && occurrenceDate <= todayYmd && cycles < 24) {
    cycles += 1;
    const existing = app.findRecordsByFilter(
      "transactions",
      "recurring_rule = {:ruleId} && occurrence_date = {:occDate}",
      "",
      1,
      0,
      { ruleId: rule.id, occDate: occurrenceDate },
    );

    if (!existing || existing.length === 0) {
      const accountAmountCents = computeAccountAmountCents(origAmount, origCurrency, accCurrency, rateMicros);
      const isForeign = origCurrency !== accCurrency;
      const composedNote = ruleNote ? `${ruleName} — ${ruleNote}` : ruleName;

      const txRecord = new Record(transactionsCol);
      txRecord.set("user", rule.getString("user"));
      txRecord.set("account", rule.getString("account"));
      txRecord.set("to_account", "");
      txRecord.set("category", rule.getString("category"));
      txRecord.set("type", rule.getString("type"));
      txRecord.set("expense_type", rule.getString("expense_type") || "");
      txRecord.set("amount", accountAmountCents);
      txRecord.set("date", `${occurrenceDate} 12:00:00.000Z`);
      txRecord.set("note", composedNote.slice(0, 240));
      txRecord.set("recurring_rule", rule.id);
      txRecord.set("occurrence_date", occurrenceDate);
      txRecord.set("foreign_amount_cents", isForeign ? origAmount : 0);
      txRecord.set("foreign_currency", isForeign ? origCurrency : "");
      txRecord.set("deleted_at", "");

      app.save(txRecord);
      createdIds.push(txRecord.id);
    }

    occurrenceDate = advanceNextRunDate(occurrenceDate, frequency, billingDay);
    ruleAdvanced = true;
  }

  if (ruleAdvanced && occurrenceDate) {
    rule.set("next_run_date", `${occurrenceDate} 00:00:00.000Z`);
    app.save(rule);
    return createdIds;
  }

  return null;
}

function processDueRecurringRules(app, options) {
  const opts = options || {};
  if (opts.requireUser && !isValidRecordId(opts.userId)) {
    throw new Error("Missing or invalid authenticated user scope");
  }
  if (opts.userId && !isValidRecordId(opts.userId)) {
    throw new Error("Invalid userId scope");
  }
  if (opts.ruleId && !isValidRecordId(opts.ruleId)) {
    throw new Error("Invalid ruleId parameter");
  }

  const todayYmd = extractYmd(opts.todayYmd) || new Date().toISOString().slice(0, 10);
  const { filter, params } = buildDueFilter(opts, `${todayYmd} 23:59:59.999Z`);
  const dueRules = app.findRecordsByFilter("recurring_rules", filter, "next_run_date", 500, 0, params);

  if (!dueRules || dueRules.length === 0) {
    return { processedRules: 0, createdTransactions: 0, createdIds: [] };
  }

  const transactionsCol = app.findCollectionByNameOrId("transactions");
  let processedRules = 0;
  const createdIds = [];

  for (let i = 0; i < dueRules.length; i += 1) {
    const rule = dueRules[i];
    if (!rule) continue;
    const resultIds = processSingleRule(app, transactionsCol, rule, todayYmd, opts.ruleId);
    if (resultIds !== null) {
      processedRules += 1;
      for (const id of resultIds) createdIds.push(id);
    }
  }

  return {
    processedRules,
    createdTransactions: createdIds.length,
    createdIds,
  };
}

module.exports = {
  advanceNextRunDate,
  computeAccountAmountCents,
  processDueRecurringRules,
};
