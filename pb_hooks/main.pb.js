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
    const accountsCol = $app.findCollectionByNameOrId("accounts");
    const defaultAccount = new Record(accountsCol);
    defaultAccount.set("user", userId);
    defaultAccount.set("name", "Conto Principale");
    defaultAccount.set("type", "checking");
    defaultAccount.set("initial_balance", 0);
    defaultAccount.set("currency", "EUR");
    defaultAccount.set("color", "#0066FF");
    defaultAccount.set("archived", false);
    $app.save(defaultAccount);

    const categoriesCol = $app.findCollectionByNameOrId("categories");
    const defaultCategories = [
      { name: "Spesa", type: "expense", icon: "shopping-cart", color: "#0066FF" },
      { name: "Ristoranti", type: "expense", icon: "utensils", color: "#D97706" },
      { name: "Trasporti", type: "expense", icon: "car", color: "#0284C7" },
      { name: "Casa & Bollette", type: "expense", icon: "home", color: "#0D9488" },
      { name: "Salute", type: "expense", icon: "heart-pulse", color: "#E11D48" },
      { name: "Svago", type: "expense", icon: "sparkles", color: "#EA580C" },
      { name: "Stipendio", type: "income", icon: "wallet", color: "#0D9488" },
    ];

    for (const cat of defaultCategories) {
      const rec = new Record(categoriesCol);
      rec.set("user", userId);
      rec.set("name", cat.name);
      rec.set("type", cat.type);
      rec.set("icon", cat.icon);
      rec.set("color", cat.color);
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
