/**
 * Default taxonomy & account seeding for newly created users,
 * plus creation defaults for recurring_rules.
 */

const DEFAULT_ACCOUNT_TYPES = [
  { code: "checking", name: "Conto Corrente", icon: "landmark", color: "#0066FF", include_in_net_worth: true, sort_order: 1 },
  { code: "card", name: "Carta di Debito/Credito", icon: "credit-card", color: "#0284C7", include_in_net_worth: true, sort_order: 2 },
  { code: "cash", name: "Contanti", icon: "wallet", color: "#0D9488", include_in_net_worth: true, sort_order: 3 },
  { code: "savings", name: "Risparmio / Salvadanaio", icon: "piggy-bank", color: "#059669", include_in_net_worth: true, sort_order: 4 },
  { code: "investments", name: "Investimenti / Liquidità", icon: "trending-up", color: "#D97706", include_in_net_worth: true, sort_order: 5 },
  { code: "meal_vouchers", name: "Buoni Pasto", icon: "utensils", color: "#EA580C", include_in_net_worth: false, sort_order: 6 },
];

const DEFAULT_CATEGORIES = [
  { name: "Spesa", type: "expense", icon: "shopping-cart", color: "#0066FF", sort_order: 1 },
  { name: "Ristoranti", type: "expense", icon: "utensils", color: "#D97706", sort_order: 2 },
  { name: "Trasporti", type: "expense", icon: "car", color: "#0284C7", sort_order: 3 },
  { name: "Casa & Bollette", type: "expense", icon: "home", color: "#0D9488", sort_order: 4 },
  { name: "Salute", type: "expense", icon: "heart-pulse", color: "#E11D48", sort_order: 5 },
  { name: "Svago", type: "expense", icon: "sparkles", color: "#EA580C", sort_order: 6 },
  { name: "Stipendio", type: "income", icon: "wallet", color: "#0D9488", sort_order: 7 },
  { name: "Rimborsi & Extra", type: "both", icon: "arrow-left-right", color: "#0891B2", sort_order: 8 },
];

const DEFAULT_TRANSACTION_TYPES = [
  { code: "fixed", name: "Spesa Fissa", applies_to: "expense", icon: "lock", color: "#0066FF", sort_order: 1 },
  { code: "variable", name: "Spesa Variabile", applies_to: "expense", icon: "sliders-horizontal", color: "#0284C7", sort_order: 2 },
  { code: "need", name: "Necessità", applies_to: "expense", icon: "shield-check", color: "#0D9488", sort_order: 3 },
  { code: "want", name: "Svago / Desideri", applies_to: "expense", icon: "sparkles", color: "#D97706", sort_order: 4 },
  { code: "reimbursable", name: "Rimborsabile", applies_to: "both", icon: "receipt", color: "#EA580C", sort_order: 5 },
  { code: "work", name: "Lavoro / P.IVA", applies_to: "both", icon: "briefcase", color: "#475569", sort_order: 6 },
];

function seedDefaultUserData(app, userId, security) {
  try {
    const existingTypes = app.findRecordsByFilter(
      "account_types",
      "user = {:uid}",
      "",
      1,
      0,
      { uid: userId },
    );
    if (existingTypes && existingTypes.length > 0) {
      return;
    }

    if (security) {
      try {
        const userRec = app.findRecordById("users", userId);
        if (userRec && !userRec.getString("crypto_salt")) {
          userRec.set(
            "crypto_salt",
            security.randomStringWithAlphabet(
              24,
              "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/",
            ),
          );
          app.save(userRec);
        }
      } catch {
        // Ignore if user lookup fails
      }
    }

    const accountTypesCol = app.findCollectionByNameOrId("account_types");
    let checkingTypeId = "";
    for (const accType of DEFAULT_ACCOUNT_TYPES) {
      const rec = new Record(accountTypesCol);
      rec.set("user", userId);
      rec.set("code", accType.code);
      rec.set("name", accType.name);
      rec.set("icon", accType.icon);
      rec.set("color", accType.color);
      rec.set("include_in_net_worth", accType.include_in_net_worth);
      rec.set("sort_order", accType.sort_order);
      rec.set("archived", false);
      app.save(rec);
      if (accType.code === "checking") {
        checkingTypeId = rec.id;
      }
    }

    const accountsCol = app.findCollectionByNameOrId("accounts");
    const defaultAccount = new Record(accountsCol);
    defaultAccount.set("user", userId);
    defaultAccount.set("name", "Conto Principale");
    defaultAccount.set("type", "checking");
    defaultAccount.set("account_type", checkingTypeId);
    defaultAccount.set("icon", "landmark");
    defaultAccount.set("include_in_net_worth", true);
    defaultAccount.set("initial_balance", 0);
    defaultAccount.set("currency", "EUR");
    defaultAccount.set("color", "#0066FF");
    defaultAccount.set("sort_order", 1);
    defaultAccount.set("archived", false);
    app.save(defaultAccount);

    const categoriesCol = app.findCollectionByNameOrId("categories");
    for (const cat of DEFAULT_CATEGORIES) {
      const rec = new Record(categoriesCol);
      rec.set("user", userId);
      rec.set("name", cat.name);
      rec.set("type", cat.type);
      rec.set("icon", cat.icon);
      rec.set("color", cat.color);
      rec.set("parent", "");
      rec.set("sort_order", cat.sort_order);
      rec.set("archived", false);
      app.save(rec);
    }

    const txTypesCol = app.findCollectionByNameOrId("transaction_types");
    for (const txType of DEFAULT_TRANSACTION_TYPES) {
      const rec = new Record(txTypesCol);
      rec.set("user", userId);
      rec.set("code", txType.code);
      rec.set("name", txType.name);
      rec.set("applies_to", txType.applies_to);
      rec.set("icon", txType.icon);
      rec.set("color", txType.color);
      rec.set("sort_order", txType.sort_order);
      rec.set("archived", false);
      app.save(rec);
    }
  } catch {
    app.logger().error("Failed to seed defaults for user", "userId", userId);
  }
}

function applyRecurringRuleCreateDefaults(e) {
  const info = e.requestInfo();
  const body = info && info.body ? info.body : {};

  if (body.active === undefined) {
    e.record.set("active", true);
  }
  if (body.auto_post === undefined) {
    e.record.set("auto_post", true);
  }
  if (!e.record.getString("original_currency")) {
    e.record.set("original_currency", "EUR");
  }
  if (!e.record.getInt("billing_day")) {
    const nextDate = String(e.record.getString("next_run_date") || "").slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
      const parsedDay = Number.parseInt(nextDate.slice(8, 10), 10);
      if (parsedDay >= 1 && parsedDay <= 31) {
        e.record.set("billing_day", parsedDay);
      }
    }
  }
  if (
    e.record.getString("original_currency") === "EUR" &&
    !e.record.getInt("exchange_rate_micros")
  ) {
    e.record.set("exchange_rate_micros", 1000000);
  }

  return e.next();
}

module.exports = {
  seedDefaultUserData,
  applyRecurringRuleCreateDefaults,
};
