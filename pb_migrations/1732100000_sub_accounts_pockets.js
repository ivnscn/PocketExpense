/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  const accountsCol = app.findCollectionByNameOrId("accounts");
  if (!accountsCol.fields.getByName("parent_account")) {
    accountsCol.fields.add(
      new TextField({
        name: "parent_account",
        required: false,
        max: 64,
      }),
    );
    app.save(accountsCol);
  }
}, (app) => {
  try {
    const accountsCol = app.findCollectionByNameOrId("accounts");
    accountsCol.fields.removeByName("parent_account");
    app.save(accountsCol);
  } catch {
    // Ignore rollback if collection or field does not exist
  }
});
