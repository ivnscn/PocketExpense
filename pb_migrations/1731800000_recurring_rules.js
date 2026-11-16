/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  const usersCollection = app.findCollectionByNameOrId("users");
  const accountsCollection = app.findCollectionByNameOrId("accounts");
  const categoriesCollection = app.findCollectionByNameOrId("categories");
  const transactionsCollection = app.findCollectionByNameOrId("transactions");

  const listRule = '@request.auth.id != "" && user = @request.auth.id';
  const viewRule = '@request.auth.id != "" && user = @request.auth.id';
  const createRule = '@request.auth.id != "" && @request.body.user = @request.auth.id';
  const updateRule = '@request.auth.id != "" && user = @request.auth.id && @request.body.user:isset = false';
  const deleteRule = '@request.auth.id != "" && user = @request.auth.id';

  const recurringRules = new Collection({
    type: "base",
    name: "recurring_rules",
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
        collectionId: accountsCollection.id,
        maxSelect: 1,
        cascadeDelete: false,
      },
      {
        name: "category",
        type: "relation",
        required: true,
        collectionId: categoriesCollection.id,
        maxSelect: 1,
        cascadeDelete: false,
      },
      {
        name: "name",
        type: "text",
        required: true,
        min: 1,
        max: 80,
      },
      {
        name: "kind",
        type: "select",
        required: true,
        maxSelect: 1,
        values: ["subscription", "direct_debit", "recurring_income", "installment"],
      },
      {
        name: "type",
        type: "select",
        required: true,
        maxSelect: 1,
        values: ["expense", "income"],
      },
      {
        name: "original_amount",
        type: "number",
        required: true,
        min: 1,
        onlyInt: true,
        noDecimal: true,
      },
      {
        name: "original_currency",
        type: "select",
        required: true,
        maxSelect: 1,
        values: ["EUR", "USD", "GBP", "CHF"],
      },
      {
        name: "exchange_rate_micros",
        type: "number",
        required: false,
        onlyInt: true,
        noDecimal: true,
      },
      {
        name: "frequency",
        type: "select",
        required: true,
        maxSelect: 1,
        values: ["weekly", "monthly", "quarterly", "yearly"],
      },
      {
        name: "billing_day",
        type: "number",
        required: false,
        min: 1,
        max: 31,
        onlyInt: true,
        noDecimal: true,
      },
      {
        name: "next_run_date",
        type: "date",
        required: true,
      },
      {
        name: "active",
        type: "bool",
        required: false,
      },
      {
        name: "auto_post",
        type: "bool",
        required: false,
      },
      {
        name: "note",
        type: "text",
        required: false,
        max: 240,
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
  app.save(recurringRules);

  transactionsCollection.fields.add(
    new RelationField({
      name: "recurring_rule",
      required: false,
      collectionId: recurringRules.id,
      maxSelect: 1,
      cascadeDelete: false,
    }),
    new TextField({
      name: "occurrence_date",
      required: false,
      max: 10,
    }),
    new NumberField({
      name: "foreign_amount_cents",
      required: false,
      onlyInt: true,
      noDecimal: true,
    }),
    new TextField({
      name: "foreign_currency",
      required: false,
      max: 3,
    }),
  );
  app.save(transactionsCollection);
}, (app) => {
  try {
    const transactionsCollection = app.findCollectionByNameOrId("transactions");
    transactionsCollection.fields.removeByName("recurring_rule");
    transactionsCollection.fields.removeByName("occurrence_date");
    transactionsCollection.fields.removeByName("foreign_amount_cents");
    transactionsCollection.fields.removeByName("foreign_currency");
    app.save(transactionsCollection);
  } catch {
    // Ignore if collection or fields do not exist
  }

  try {
    const recurringRules = app.findCollectionByNameOrId("recurring_rules");
    app.delete(recurringRules);
  } catch {
    // Ignore if collection does not exist
  }
});
