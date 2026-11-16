/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  const listRule = '@request.auth.id != "" && user = @request.auth.id';
  const viewRule = '@request.auth.id != "" && user = @request.auth.id';
  const createRule = '@request.auth.id != "" && @request.body.user = @request.auth.id';
  const updateRule = '@request.auth.id != "" && user = @request.auth.id && @request.body.user:isset = false';
  const deleteRule = '@request.auth.id != "" && user = @request.auth.id';

  // 1. Harden users collection rules & add E2EE key derivation metadata
  const users = app.findCollectionByNameOrId("users");
  users.listRule = '@request.auth.id != "" && id = @request.auth.id';
  users.viewRule = '@request.auth.id != "" && id = @request.auth.id';
  users.createRule = '';
  users.updateRule = '@request.auth.id != "" && id = @request.auth.id';
  users.deleteRule = '@request.auth.id != "" && id = @request.auth.id';

  users.fields.add(
    new TextField({
      name: "crypto_salt",
      required: false,
      max: 128,
    }),
    new TextField({
      name: "e2ee_verifier",
      required: false,
      max: 512,
    }),
  );
  app.save(users);

  // 2. Harden user-owned collections & prepare E2EE payload / blinded fields
  const ownedCollections = [
    "accounts",
    "categories",
    "transactions",
    "budgets",
    "recurring_rules",
  ];

  for (const colName of ownedCollections) {
    const col = app.findCollectionByNameOrId(colName);
    col.listRule = listRule;
    col.viewRule = viewRule;
    col.createRule = createRule;
    col.updateRule = updateRule;
    col.deleteRule = deleteRule;

    col.fields.add(
      new TextField({
        name: "encrypted_payload",
        required: false,
        max: 16384,
      }),
    );

    if (colName === "accounts" || colName === "categories" || colName === "recurring_rules") {
      const nameField = col.fields.getByName("name");
      if (nameField) {
        nameField.max = 512;
      }
    }

    if (colName === "transactions" || colName === "recurring_rules") {
      const noteField = col.fields.getByName("note");
      if (noteField) {
        noteField.max = 2048;
      }
    }

    if (colName === "accounts") {
      const initialBalanceField = col.fields.getByName("initial_balance");
      if (initialBalanceField) {
        initialBalanceField.required = false;
        initialBalanceField.min = 0;
        initialBalanceField.onlyInt = true;
      }
    }

    if (colName === "transactions") {
      const amountField = col.fields.getByName("amount");
      if (amountField) {
        amountField.required = false;
        amountField.min = 0;
        amountField.onlyInt = true;
      }

      const foreignAmountField = col.fields.getByName("foreign_amount_cents");
      if (foreignAmountField) {
        foreignAmountField.required = false;
        foreignAmountField.min = 0;
        foreignAmountField.onlyInt = true;
      }

      const receiptField = col.fields.getByName("receipt");
      if (receiptField) {
        receiptField.protected = true;
        receiptField.maxSize = 6291456;
        receiptField.mimeTypes = [
          "image/jpeg",
          "image/png",
          "image/webp",
          "application/pdf",
          "application/octet-stream",
        ];
      }
    }

    if (colName === "budgets") {
      const limitField = col.fields.getByName("amount_limit");
      if (limitField) {
        limitField.required = false;
        limitField.min = 0;
        limitField.onlyInt = true;
      }
    }

    if (colName === "recurring_rules") {
      const origAmountField = col.fields.getByName("original_amount");
      if (origAmountField) {
        origAmountField.required = false;
        origAmountField.min = 0;
        origAmountField.onlyInt = true;
      }
    }

    app.save(col);
  }

  // 3. Ensure SQLite view collection keeps strict owner-scoped rules
  try {
    const summaryView = app.findCollectionByNameOrId("monthly_category_summary");
    summaryView.listRule = listRule;
    summaryView.viewRule = viewRule;
    app.save(summaryView);
  } catch {
    // Ignore if view collection does not exist
  }
}, (app) => {
  try {
    const users = app.findCollectionByNameOrId("users");
    users.fields.removeByName("crypto_salt");
    users.fields.removeByName("e2ee_verifier");
    app.save(users);
  } catch {
    // Ignore
  }

  const ownedCollections = [
    "accounts",
    "categories",
    "transactions",
    "budgets",
    "recurring_rules",
  ];

  for (const colName of ownedCollections) {
    try {
      const col = app.findCollectionByNameOrId(colName);
      col.fields.removeByName("encrypted_payload");

      if (colName === "accounts") {
        const nameField = col.fields.getByName("name");
        if (nameField) nameField.max = 60;
      } else if (colName === "categories") {
        const nameField = col.fields.getByName("name");
        if (nameField) nameField.max = 40;
      } else if (colName === "recurring_rules") {
        const nameField = col.fields.getByName("name");
        if (nameField) nameField.max = 80;
        const noteField = col.fields.getByName("note");
        if (noteField) noteField.max = 240;
        const origAmountField = col.fields.getByName("original_amount");
        if (origAmountField) {
          origAmountField.required = true;
          origAmountField.min = 1;
        }
      } else if (colName === "budgets") {
        const limitField = col.fields.getByName("amount_limit");
        if (limitField) {
          limitField.required = true;
          limitField.min = 1;
        }
      } else if (colName === "transactions") {
        const noteField = col.fields.getByName("note");
        if (noteField) noteField.max = 240;
        const amountField = col.fields.getByName("amount");
        if (amountField) {
          amountField.required = true;
          amountField.min = 1;
        }
        const receiptField = col.fields.getByName("receipt");
        if (receiptField) {
          receiptField.maxSize = 5242880;
          receiptField.mimeTypes = [
            "image/jpeg",
            "image/png",
            "image/webp",
            "application/pdf",
          ];
        }
      }

      app.save(col);
    } catch {
      // Ignore
    }
  }
});
