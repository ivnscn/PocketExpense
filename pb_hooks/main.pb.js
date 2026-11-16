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
