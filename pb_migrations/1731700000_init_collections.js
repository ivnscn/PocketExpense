/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  const usersCollection = app.findCollectionByNameOrId("users");

  const listRule = '@request.auth.id != "" && user = @request.auth.id';
  const viewRule = '@request.auth.id != "" && user = @request.auth.id';
  const createRule = '@request.auth.id != "" && @request.body.user = @request.auth.id';
  const updateRule = '@request.auth.id != "" && user = @request.auth.id && @request.body.user:isset = false';
  const deleteRule = '@request.auth.id != "" && user = @request.auth.id';

  // 1. accounts
  const accounts = new Collection({
    type: "base",
    name: "accounts",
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
        name: "name",
        type: "text",
        required: true,
        min: 1,
        max: 60,
      },
      {
        name: "type",
        type: "select",
        required: true,
        maxSelect: 1,
        values: ["checking", "cash", "card", "savings"],
      },
      {
        name: "initial_balance",
        type: "number",
        required: false,
        onlyInt: true,
        noDecimal: true,
      },
      {
        name: "currency",
        type: "text",
        required: false,
        max: 3,
      },
      {
        name: "color",
        type: "text",
        required: false,
        max: 7,
      },
      {
        name: "archived",
        type: "bool",
        required: false,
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
  app.save(accounts);

  // 2. categories
  const categories = new Collection({
    type: "base",
    name: "categories",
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
        name: "name",
        type: "text",
        required: true,
        min: 1,
        max: 40,
      },
      {
        name: "type",
        type: "select",
        required: true,
        maxSelect: 1,
        values: ["expense", "income"],
      },
      {
        name: "icon",
        type: "text",
        required: false,
        max: 40,
      },
      {
        name: "color",
        type: "text",
        required: false,
        max: 7,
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
  app.save(categories);

  // 3. transactions
  const transactions = new Collection({
    type: "base",
    name: "transactions",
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
        name: "account",
        type: "relation",
        required: true,
        collectionId: accounts.id,
        maxSelect: 1,
        cascadeDelete: false,
      },
      {
        name: "to_account",
        type: "relation",
        required: false,
        collectionId: accounts.id,
        maxSelect: 1,
        cascadeDelete: false,
      },
      {
        name: "category",
        type: "relation",
        required: false,
        collectionId: categories.id,
        maxSelect: 1,
        cascadeDelete: false,
      },
      {
        name: "type",
        type: "select",
        required: true,
        maxSelect: 1,
        values: ["expense", "income", "transfer"],
      },
      {
        name: "amount",
        type: "number",
        required: true,
        min: 1,
        onlyInt: true,
        noDecimal: true,
      },
      {
        name: "date",
        type: "date",
        required: true,
      },
      {
        name: "note",
        type: "text",
        required: false,
        max: 240,
      },
      {
        name: "receipt",
        type: "file",
        required: false,
        maxSelect: 1,
        maxSize: 5242880,
        protected: true,
        mimeTypes: [
          "image/jpeg",
          "image/png",
          "image/webp",
          "application/pdf",
        ],
      },
      {
        name: "deleted_at",
        type: "date",
        required: false,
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
  app.save(transactions);

  // 4. budgets
  const budgets = new Collection({
    type: "base",
    name: "budgets",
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
        name: "category",
        type: "relation",
        required: true,
        collectionId: categories.id,
        maxSelect: 1,
        cascadeDelete: true,
      },
      {
        name: "amount_limit",
        type: "number",
        required: true,
        min: 1,
        onlyInt: true,
        noDecimal: true,
      },
      {
        name: "period",
        type: "select",
        required: true,
        maxSelect: 1,
        values: ["monthly", "weekly"],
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
  app.save(budgets);

  // 5. monthly_category_summary (SQLite View)
  const monthlyCategorySummary = new Collection({
    type: "view",
    name: "monthly_category_summary",
    listRule,
    viewRule,
    viewQuery: `
      SELECT
        (t.user || "_" || strftime("%Y-%m", t.date) || "_" || COALESCE(NULLIF(t.category, ""), "uncategorized") || "_" || t.type) AS id,
        t.user AS user,
        t.category AS category,
        t.type AS type,
        strftime("%Y-%m", t.date) AS month,
        SUM(t.amount) AS total_cents,
        COUNT(*) AS tx_count
      FROM transactions t
      WHERE t.deleted_at = ""
      GROUP BY t.user, month, t.category, t.type
    `,
  });
  app.save(monthlyCategorySummary);
}, (app) => {
  const names = [
    "monthly_category_summary",
    "budgets",
    "transactions",
    "categories",
    "accounts",
  ];
  for (const name of names) {
    try {
      const col = app.findCollectionByNameOrId(name);
      app.delete(col);
    } catch {
      // Ignore if collection does not exist
    }
  }
});
