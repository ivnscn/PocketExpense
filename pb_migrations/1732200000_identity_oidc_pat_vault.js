/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  const users = app.findCollectionByNameOrId("users");
  users.listRule = '@request.auth.id != "" && id = @request.auth.id';
  users.viewRule = '@request.auth.id != "" && id = @request.auth.id';
  users.createRule = "";
  users.updateRule = '@request.auth.id != "" && id = @request.auth.id';
  users.deleteRule = '@request.auth.id != "" && id = @request.auth.id';

  if (users.oauth2) {
    users.oauth2.enabled = true;
    if (users.oauth2.mappedFields && !users.oauth2.mappedFields.name) {
      users.oauth2.mappedFields.name = "name";
    }
  }

  if (!users.fields.getByName("vault_wrapped_key")) {
    users.fields.add(
      new TextField({
        name: "vault_wrapped_key",
        required: false,
        max: 1024,
      }),
    );
  }
  if (!users.fields.getByName("auth_method")) {
    users.fields.add(
      new TextField({
        name: "auth_method",
        required: false,
        max: 32,
      }),
    );
  }
  app.save(users);

  const listRule = '@request.auth.id != "" && user = @request.auth.id';
  const viewRule = '@request.auth.id != "" && user = @request.auth.id';
  const createRule = '@request.auth.id != "" && @request.body.user = @request.auth.id';
  const updateRule = '@request.auth.id != "" && user = @request.auth.id && @request.body.user:isset = false';
  const deleteRule = '@request.auth.id != "" && user = @request.auth.id';

  const pat = new Collection({
    type: "base",
    name: "personal_access_tokens",
    listRule,
    viewRule,
    createRule,
    updateRule,
    deleteRule,
    indexes: [
      "CREATE UNIQUE INDEX idx_pat_token_hash ON personal_access_tokens (token_hash)",
      "CREATE INDEX idx_pat_user ON personal_access_tokens (user)",
    ],
    fields: [
      {
        name: "user",
        type: "relation",
        required: true,
        collectionId: users.id,
        maxSelect: 1,
        cascadeDelete: true,
      },
      {
        name: "name",
        type: "text",
        required: true,
        min: 1,
        max: 120,
      },
      {
        name: "token_hash",
        type: "text",
        required: true,
        min: 64,
        max: 128,
        pattern: "^[a-f0-9]{64}$",
      },
      {
        name: "token_prefix",
        type: "text",
        required: true,
        min: 6,
        max: 24,
      },
      {
        name: "scope",
        type: "select",
        required: true,
        maxSelect: 1,
        values: ["read_only", "read_write"],
      },
      {
        name: "expires_at",
        type: "date",
        required: false,
      },
      {
        name: "last_used_at",
        type: "date",
        required: false,
      },
      {
        name: "revoked",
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
  app.save(pat);
}, (app) => {
  try {
    const pat = app.findCollectionByNameOrId("personal_access_tokens");
    app.delete(pat);
  } catch {
    // Ignore if collection does not exist
  }

  try {
    const users = app.findCollectionByNameOrId("users");
    users.fields.removeByName("vault_wrapped_key");
    users.fields.removeByName("auth_method");
    app.save(users);
  } catch {
    // Ignore if collection or fields do not exist
  }
});
