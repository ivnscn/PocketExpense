/// <reference path="../pb_data/types.d.ts" />

onBootstrap((e) => {
  e.next();
  try {
    $os.chmod("/pb/pb_data", 0o700);
  } catch {
    // Ignore when running outside Docker container layout
  }
});

routerUse((e) => {
  const reqPath = e.request && e.request.url ? String(e.request.url.path || "") : "";
  const isAdminUi = reqPath === "/_" || reqPath.startsWith("/_/");

  const header = e.response.header();
  header.set("X-Content-Type-Options", "nosniff");
  header.set("Referrer-Policy", "no-referrer");
  header.set("X-Frame-Options", "SAMEORIGIN");
  header.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");

  if (isAdminUi) {
    header.set(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'self'",
    );
  } else {
    header.set(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-src 'self' blob:; font-src 'self' data:; connect-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'",
    );
  }

  return e.next();
});

onRecordCreateRequest((e) => {
  const disableSignup =
    String($os.getenv("DISABLE_SIGNUP") || "")
      .trim()
      .toLowerCase() === "true";

  if (disableSignup && !e.hasSuperuserAuth()) {
    return e.json(403, { message: "Public registration is disabled." });
  }

  return e.next();
}, "users");

onRecordAfterCreateSuccess((e) => {
  const userId = e.record.id;

  try {
    const accountTypesCol = $app.findCollectionByNameOrId("account_types");
    const defaultAccountTypes = [
      {
        code: "checking",
        name: "Conto Corrente",
        icon: "landmark",
        color: "#0066FF",
        include_in_net_worth: true,
        sort_order: 1,
      },
      {
        code: "card",
        name: "Carta di Debito/Credito",
        icon: "credit-card",
        color: "#0284C7",
        include_in_net_worth: true,
        sort_order: 2,
      },
      {
        code: "cash",
        name: "Contanti",
        icon: "wallet",
        color: "#0D9488",
        include_in_net_worth: true,
        sort_order: 3,
      },
      {
        code: "savings",
        name: "Risparmio / Salvadanaio",
        icon: "piggy-bank",
        color: "#059669",
        include_in_net_worth: true,
        sort_order: 4,
      },
      {
        code: "investments",
        name: "Investimenti / Liquidità",
        icon: "trending-up",
        color: "#D97706",
        include_in_net_worth: true,
        sort_order: 5,
      },
      {
        code: "meal_vouchers",
        name: "Buoni Pasto",
        icon: "utensils",
        color: "#EA580C",
        include_in_net_worth: false,
        sort_order: 6,
      },
    ];

    let checkingTypeId = "";
    for (const accType of defaultAccountTypes) {
      const rec = new Record(accountTypesCol);
      rec.set("user", userId);
      rec.set("code", accType.code);
      rec.set("name", accType.name);
      rec.set("icon", accType.icon);
      rec.set("color", accType.color);
      rec.set("include_in_net_worth", accType.include_in_net_worth);
      rec.set("sort_order", accType.sort_order);
      rec.set("archived", false);
      $app.save(rec);
      if (accType.code === "checking") {
        checkingTypeId = rec.id;
      }
    }

    const accountsCol = $app.findCollectionByNameOrId("accounts");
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
    $app.save(defaultAccount);

    const categoriesCol = $app.findCollectionByNameOrId("categories");
    const defaultCategories = [
      { name: "Spesa", type: "expense", icon: "shopping-cart", color: "#0066FF", sort_order: 1 },
      { name: "Ristoranti", type: "expense", icon: "utensils", color: "#D97706", sort_order: 2 },
      { name: "Trasporti", type: "expense", icon: "car", color: "#0284C7", sort_order: 3 },
      { name: "Casa & Bollette", type: "expense", icon: "home", color: "#0D9488", sort_order: 4 },
      { name: "Salute", type: "expense", icon: "heart-pulse", color: "#E11D48", sort_order: 5 },
      { name: "Svago", type: "expense", icon: "sparkles", color: "#EA580C", sort_order: 6 },
      { name: "Stipendio", type: "income", icon: "wallet", color: "#0D9488", sort_order: 7 },
      { name: "Rimborsi & Extra", type: "both", icon: "arrow-left-right", color: "#0891B2", sort_order: 8 },
    ];

    for (const cat of defaultCategories) {
      const rec = new Record(categoriesCol);
      rec.set("user", userId);
      rec.set("name", cat.name);
      rec.set("type", cat.type);
      rec.set("icon", cat.icon);
      rec.set("color", cat.color);
      rec.set("parent", "");
      rec.set("sort_order", cat.sort_order);
      rec.set("archived", false);
      $app.save(rec);
    }

    const txTypesCol = $app.findCollectionByNameOrId("transaction_types");
    const defaultTxTypes = [
      {
        code: "fixed",
        name: "Spesa Fissa",
        applies_to: "expense",
        icon: "lock",
        color: "#0066FF",
        sort_order: 1,
      },
      {
        code: "variable",
        name: "Spesa Variabile",
        applies_to: "expense",
        icon: "sliders-horizontal",
        color: "#0284C7",
        sort_order: 2,
      },
      {
        code: "need",
        name: "Necessità",
        applies_to: "expense",
        icon: "shield-check",
        color: "#0D9488",
        sort_order: 3,
      },
      {
        code: "want",
        name: "Svago / Desideri",
        applies_to: "expense",
        icon: "sparkles",
        color: "#D97706",
        sort_order: 4,
      },
      {
        code: "reimbursable",
        name: "Rimborsabile",
        applies_to: "both",
        icon: "receipt",
        color: "#EA580C",
        sort_order: 5,
      },
      {
        code: "work",
        name: "Lavoro / P.IVA",
        applies_to: "both",
        icon: "briefcase",
        color: "#475569",
        sort_order: 6,
      },
    ];

    for (const txType of defaultTxTypes) {
      const rec = new Record(txTypesCol);
      rec.set("user", userId);
      rec.set("code", txType.code);
      rec.set("name", txType.name);
      rec.set("applies_to", txType.applies_to);
      rec.set("icon", txType.icon);
      rec.set("color", txType.color);
      rec.set("sort_order", txType.sort_order);
      rec.set("archived", false);
      $app.save(rec);
    }
  } catch {
    $app.logger().error("Failed to seed defaults for user", "userId", userId);
  }

  e.next();
}, "users");

onRecordCreateRequest((e) => {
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

  e.next();
}, "recurring_rules");

cronAdd("process_recurring_rules", "15 0 * * *", () => {
  try {
    const processor = require(`${__hooks}/recurring_processor.js`);
    processor.processDueRecurringRules($app, {});
  } catch {
    $app.logger().error("Failed to run process_recurring_rules cron");
  }
});

routerAdd(
  "POST",
  "/api/recurring/run-due",
  (e) => {
    const userId = e.auth ? String(e.auth.id || "") : "";
    if (!userId || !/^[a-z0-9]{15}$/.test(userId)) {
      return e.json(401, { message: "Unauthorized" });
    }

    try {
      const info = e.requestInfo();
      const body = info && info.body ? info.body : {};
      const rawRuleId = typeof body.ruleId === "string" ? body.ruleId.trim() : "";

      if (rawRuleId) {
        if (
          rawRuleId.includes("..") ||
          rawRuleId.includes("/") ||
          rawRuleId.includes("\\") ||
          rawRuleId.includes("\0") ||
          !/^[a-z0-9]{15}$/.test(rawRuleId)
        ) {
          return e.json(400, { message: "Invalid ruleId parameter" });
        }
      }

      const processor = require(`${__hooks}/recurring_processor.js`);
      const result = processor.processDueRecurringRules($app, {
        userId,
        ruleId: rawRuleId,
        requireUser: true,
      });
      return e.json(200, result);
    } catch {
      $app.logger().error("Failed /api/recurring/run-due", "userId", userId);
      return e.json(500, { message: "Errore elaborazione ricorrenze" });
    }
  },
  $apis.requireAuth(),
);
