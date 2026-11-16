/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  const usersCollection = app.findCollectionByNameOrId("users");
  const categoriesCol = app.findCollectionByNameOrId("categories");
  const accountsCol = app.findCollectionByNameOrId("accounts");
  const transactionsCol = app.findCollectionByNameOrId("transactions");
  const budgetsCol = app.findCollectionByNameOrId("budgets");
  const recurringRulesCol = app.findCollectionByNameOrId("recurring_rules");

  const listRule = '@request.auth.id != "" && user = @request.auth.id';
  const viewRule = '@request.auth.id != "" && user = @request.auth.id';
  const createRule = '@request.auth.id != "" && @request.body.user = @request.auth.id';
  const updateRule = '@request.auth.id != "" && user = @request.auth.id && @request.body.user:isset = false';
  const deleteRule = '@request.auth.id != "" && user = @request.auth.id';

  // 1. Create account_types collection
  const accountTypes = new Collection({
    type: "base",
    name: "account_types",
    listRule,
    viewRule,
    createRule,
    updateRule,
    deleteRule,
    fields: [
      {
        name: "user",
        type: "relation",
        required: true,
        collectionId: usersCollection.id,
        maxSelect: 1,
        cascadeDelete: true,
      },
      {
        name: "code",
        type: "text",
        required: false,
        max: 64,
      },
      {
        name: "name",
        type: "text",
        required: true,
        min: 1,
        max: 512,
      },
      {
        name: "icon",
        type: "text",
        required: false,
        max: 60,
      },
      {
        name: "color",
        type: "text",
        required: false,
        max: 16,
      },
      {
        name: "include_in_net_worth",
        type: "bool",
        required: false,
      },
      {
        name: "sort_order",
        type: "number",
        required: false,
        onlyInt: true,
        noDecimal: true,
      },
      {
        name: "archived",
        type: "bool",
        required: false,
      },
      {
        name: "encrypted_payload",
        type: "text",
        required: false,
        max: 16384,
      },
      {
        name: "created",
        type: "autodate",
        onCreate: true,
        onUpdate: false,
      },
      {
        name: "updated",
        type: "autodate",
        onCreate: true,
        onUpdate: true,
      },
    ],
  });
  app.save(accountTypes);

  // 2. Create transaction_types collection
  const transactionTypes = new Collection({
    type: "base",
    name: "transaction_types",
    listRule,
    viewRule,
    createRule,
    updateRule,
    deleteRule,
    fields: [
      {
        name: "user",
        type: "relation",
        required: true,
        collectionId: usersCollection.id,
        maxSelect: 1,
        cascadeDelete: true,
      },
      {
        name: "code",
        type: "text",
        required: false,
        max: 64,
      },
      {
        name: "name",
        type: "text",
        required: true,
        min: 1,
        max: 512,
      },
      {
        name: "applies_to",
        type: "select",
        required: true,
        maxSelect: 1,
        values: ["expense", "income", "both"],
      },
      {
        name: "icon",
        type: "text",
        required: false,
        max: 60,
      },
      {
        name: "color",
        type: "text",
        required: false,
        max: 16,
      },
      {
        name: "sort_order",
        type: "number",
        required: false,
        onlyInt: true,
        noDecimal: true,
      },
      {
        name: "archived",
        type: "bool",
        required: false,
      },
      {
        name: "encrypted_payload",
        type: "text",
        required: false,
        max: 16384,
      },
      {
        name: "created",
        type: "autodate",
        onCreate: true,
        onUpdate: false,
      },
      {
        name: "updated",
        type: "autodate",
        onCreate: true,
        onUpdate: true,
      },
    ],
  });
  app.save(transactionTypes);

  // 3. Enhance categories collection
  const catTypeField = categoriesCol.fields.getByName("type");
  if (catTypeField) {
    catTypeField.values = ["expense", "income", "both"];
  }
  const catIconField = categoriesCol.fields.getByName("icon");
  if (catIconField) {
    catIconField.max = 60;
  }
  const catColorField = categoriesCol.fields.getByName("color");
  if (catColorField) {
    catColorField.max = 16;
  }
  categoriesCol.fields.add(
    new TextField({
      name: "parent",
      required: false,
      max: 64,
    }),
    new NumberField({
      name: "sort_order",
      required: false,
      onlyInt: true,
      noDecimal: true,
    }),
    new BoolField({
      name: "archived",
      required: false,
    }),
  );
  app.save(categoriesCol);

  // 4. Enhance accounts collection
  const accTypeField = accountsCol.fields.getByName("type");
  if (accTypeField) {
    accTypeField.values = [
      "checking",
      "cash",
      "card",
      "savings",
      "investments",
      "meal_vouchers",
      "custom",
    ];
  }
  const accColorField = accountsCol.fields.getByName("color");
  if (accColorField) {
    accColorField.max = 16;
  }
  accountsCol.fields.add(
    new TextField({
      name: "account_type",
      required: false,
      max: 64,
    }),
    new TextField({
      name: "icon",
      required: false,
      max: 60,
    }),
    new BoolField({
      name: "include_in_net_worth",
      required: false,
    }),
    new NumberField({
      name: "sort_order",
      required: false,
      onlyInt: true,
      noDecimal: true,
    }),
  );
  app.save(accountsCol);

  // 5. Enhance transactions collection
  transactionsCol.fields.add(
    new TextField({
      name: "expense_type",
      required: false,
      max: 64,
    }),
    new TextField({
      name: "tags",
      required: false,
      max: 1024,
    }),
  );
  app.save(transactionsCol);

  // 6. Enhance recurring_rules collection
  recurringRulesCol.fields.add(
    new TextField({
      name: "expense_type",
      required: false,
      max: 64,
    }),
  );
  app.save(recurringRulesCol);

  // 7. Enhance budgets collection
  const budgetCategoryField = budgetsCol.fields.getByName("category");
  if (budgetCategoryField) {
    budgetCategoryField.required = false;
    budgetCategoryField.cascadeDelete = false;
  }
  const budgetPeriodField = budgetsCol.fields.getByName("period");
  if (budgetPeriodField) {
    budgetPeriodField.values = [
      "weekly",
      "monthly",
      "quarterly",
      "yearly",
      "custom_range",
    ];
  }
  budgetsCol.fields.add(
    new TextField({
      name: "name",
      required: false,
      max: 512,
    }),
    new TextField({
      name: "icon",
      required: false,
      max: 60,
    }),
    new TextField({
      name: "color",
      required: false,
      max: 16,
    }),
    new SelectField({
      name: "scope_type",
      required: false,
      maxSelect: 1,
      values: ["single_category", "multi_category", "expense_type"],
    }),
    new TextField({
      name: "categories_json",
      required: false,
      max: 2048,
    }),
    new TextField({
      name: "expense_type",
      required: false,
      max: 64,
    }),
    new TextField({
      name: "start_date",
      required: false,
      max: 10,
    }),
    new TextField({
      name: "end_date",
      required: false,
      max: 10,
    }),
    new BoolField({
      name: "rollover_unused",
      required: false,
    }),
    new NumberField({
      name: "sort_order",
      required: false,
      onlyInt: true,
      noDecimal: true,
    }),
    new BoolField({
      name: "archived",
      required: false,
    }),
  );
  app.save(budgetsCol);

  // 8. Backfill defaults for existing users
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

  const defaultTransactionTypes = [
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

  const existingUsers = app.findRecordsByFilter("users", "id != ''", "", 500, 0);
  for (const user of existingUsers) {
    if (!user) continue;
    const uid = user.id;

    // Seed account_types for existing user if none exist
    const existingAccTypes = app.findRecordsByFilter(
      "account_types",
      "user = {:uid}",
      "sort_order",
      50,
      0,
      { uid },
    );

    const typeMapByCode = {};
    if (!existingAccTypes || existingAccTypes.length === 0) {
      for (const item of defaultAccountTypes) {
        const rec = new Record(accountTypes);
        rec.set("user", uid);
        rec.set("code", item.code);
        rec.set("name", item.name);
        rec.set("icon", item.icon);
        rec.set("color", item.color);
        rec.set("include_in_net_worth", item.include_in_net_worth);
        rec.set("sort_order", item.sort_order);
        rec.set("archived", false);
        app.save(rec);
        typeMapByCode[item.code] = rec;
      }
    } else {
      for (const rec of existingAccTypes) {
        const code = String(rec.getString("code") || "");
        if (code) typeMapByCode[code] = rec;
      }
    }

    // Link existing accounts to account_types
    const userAccounts = app.findRecordsByFilter(
      "accounts",
      "user = {:uid}",
      "created",
      500,
      0,
      { uid },
    );
    for (let i = 0; i < userAccounts.length; i += 1) {
      const acc = userAccounts[i];
      if (!acc) continue;
      let dirty = false;
      const legacyCode = String(acc.getString("type") || "checking");
      const matchedType = typeMapByCode[legacyCode] || typeMapByCode.checking;
      if (!acc.getString("account_type") && matchedType) {
        acc.set("account_type", matchedType.id);
        acc.set("include_in_net_worth", matchedType.getBool("include_in_net_worth"));
        if (!acc.getString("icon")) {
          acc.set("icon", matchedType.getString("icon"));
        }
        dirty = true;
      }
      if (!acc.getInt("sort_order")) {
        acc.set("sort_order", i + 1);
        dirty = true;
      }
      if (dirty) {
        app.save(acc);
      }
    }

    // Seed transaction_types for existing user if none exist
    const existingTxTypes = app.findRecordsByFilter(
      "transaction_types",
      "user = {:uid}",
      "sort_order",
      50,
      0,
      { uid },
    );
    if (!existingTxTypes || existingTxTypes.length === 0) {
      for (const item of defaultTransactionTypes) {
        const rec = new Record(transactionTypes);
        rec.set("user", uid);
        rec.set("code", item.code);
        rec.set("name", item.name);
        rec.set("applies_to", item.applies_to);
        rec.set("icon", item.icon);
        rec.set("color", item.color);
        rec.set("sort_order", item.sort_order);
        rec.set("archived", false);
        app.save(rec);
      }
    }

    // Backfill sort_order on existing categories
    const userCats = app.findRecordsByFilter(
      "categories",
      "user = {:uid}",
      "created",
      500,
      0,
      { uid },
    );
    for (let i = 0; i < userCats.length; i += 1) {
      const cat = userCats[i];
      if (!cat) continue;
      if (!cat.getInt("sort_order")) {
        cat.set("sort_order", i + 1);
        app.save(cat);
      }
    }
  }
}, (app) => {
  try {
    const budgetsCol = app.findCollectionByNameOrId("budgets");
    const catField = budgetsCol.fields.getByName("category");
    if (catField) {
      catField.required = true;
      catField.cascadeDelete = true;
    }
    const periodField = budgetsCol.fields.getByName("period");
    if (periodField) {
      periodField.values = ["monthly", "weekly"];
    }
    for (const f of [
      "name",
      "icon",
      "color",
      "scope_type",
      "categories_json",
      "expense_type",
      "start_date",
      "end_date",
      "rollover_unused",
      "sort_order",
      "archived",
    ]) {
      budgetsCol.fields.removeByName(f);
    }
    app.save(budgetsCol);
  } catch {
    // Ignore
  }

  try {
    const recurringRulesCol = app.findCollectionByNameOrId("recurring_rules");
    recurringRulesCol.fields.removeByName("expense_type");
    app.save(recurringRulesCol);
  } catch {
    // Ignore
  }

  try {
    const transactionsCol = app.findCollectionByNameOrId("transactions");
    transactionsCol.fields.removeByName("expense_type");
    transactionsCol.fields.removeByName("tags");
    app.save(transactionsCol);
  } catch {
    // Ignore
  }

  try {
    const accountsCol = app.findCollectionByNameOrId("accounts");
    const typeField = accountsCol.fields.getByName("type");
    if (typeField) {
      typeField.values = ["checking", "cash", "card", "savings"];
    }
    for (const f of ["account_type", "icon", "include_in_net_worth", "sort_order"]) {
      accountsCol.fields.removeByName(f);
    }
    app.save(accountsCol);
  } catch {
    // Ignore
  }

  try {
    const categoriesCol = app.findCollectionByNameOrId("categories");
    const typeField = categoriesCol.fields.getByName("type");
    if (typeField) {
      typeField.values = ["expense", "income"];
    }
    for (const f of ["parent", "sort_order", "archived"]) {
      categoriesCol.fields.removeByName(f);
    }
    app.save(categoriesCol);
  } catch {
    // Ignore
  }

  for (const name of ["transaction_types", "account_types"]) {
    try {
      const col = app.findCollectionByNameOrId(name);
      app.delete(col);
    } catch {
      // Ignore
    }
  }
});
