/// <reference path="../pb_data/types.d.ts" />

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
  } catch (err) {
    $app.logger().error("Failed to seed defaults for user", "userId", userId, "error", String(err));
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
  } catch (err) {
    $app.logger().error("Failed to run process_recurring_rules cron", "error", String(err));
  }
});

routerAdd(
  "POST",
  "/api/recurring/run-due",
  (e) => {
    const userId = e.auth ? e.auth.id : "";
    if (!userId) {
      return e.json(401, { message: "Unauthorized" });
    }

    try {
      const info = e.requestInfo();
      const body = info && info.body ? info.body : {};
      const ruleId = typeof body.ruleId === "string" ? body.ruleId : "";
      const processor = require(`${__hooks}/recurring_processor.js`);
      const result = processor.processDueRecurringRules($app, { userId, ruleId });
      return e.json(200, result);
    } catch (err) {
      $app.logger().error("Failed /api/recurring/run-due", "userId", userId, "error", String(err));
      return e.json(500, { message: String(err) });
    }
  },
  $apis.requireAuth(),
);
