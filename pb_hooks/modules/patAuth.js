/**
 * OIDC/SSO provisioning, Personal Access Token (PAT) authentication middleware,
 * and PAT verification endpoint helpers for PocketBase JSVM.
 */

const SALT_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function configureOidcFromEnv(app, os) {
  try {
    const users = app.findCollectionByNameOrId("users");
    if (!users.oauth2) return;

    let dirty = false;
    if (!users.oauth2.enabled) {
      users.oauth2.enabled = true;
      dirty = true;
    }
    if (users.oauth2.mappedFields && !users.oauth2.mappedFields.name) {
      users.oauth2.mappedFields.name = "name";
      dirty = true;
    }

    const clientId = String(os.getenv("OIDC_CLIENT_ID") || "").trim();
    const clientSecret = String(os.getenv("OIDC_CLIENT_SECRET") || "").trim();
    const authURL = String(os.getenv("OIDC_AUTH_URL") || "").trim();
    const tokenURL = String(os.getenv("OIDC_TOKEN_URL") || "").trim();
    const userInfoURL = String(os.getenv("OIDC_USERINFO_URL") || "").trim();

    if (clientId && clientSecret && authURL && tokenURL && userInfoURL) {
      const displayName =
        String(os.getenv("OIDC_DISPLAY_NAME") || "").trim() || "Single Sign-On (OIDC)";
      const pkceRaw = String(os.getenv("OIDC_PKCE") || "").trim().toLowerCase();
      const pkce = pkceRaw !== "false";

      const current = Array.isArray(users.oauth2.providers) ? users.oauth2.providers : [];
      const nextProviders = [];
      for (const p of current) {
        if (p && p.name !== "oidc") {
          nextProviders.push(p);
        }
      }
      nextProviders.push({
        name: "oidc",
        clientId,
        clientSecret,
        authURL,
        tokenURL,
        userInfoURL,
        displayName,
        pkce,
        extra: {},
      });
      users.oauth2.providers = nextProviders;
      dirty = true;
    }

    if (dirty) {
      app.save(users);
    }
  } catch {
    app.logger().error("Failed to configure OIDC provider from environment");
  }
}

function handleOAuth2AuthRequest(e, os, pbSecurity) {
  const isNew = Boolean(e.isNewRecord || !e.record);
  if (isNew) {
    const disableSignup =
      String(os.getenv("DISABLE_SIGNUP") || "")
        .trim()
        .toLowerCase() === "true";

    if (disableSignup && !e.hasSuperuserAuth()) {
      return e.json(403, { message: "Registrazione pubblica disabilitata dall'amministratore." });
    }

    if (!e.createData) {
      e.createData = {};
    }
    e.createData["auth_method"] = "oidc";
    if (!e.createData["crypto_salt"]) {
      e.createData["crypto_salt"] = pbSecurity.randomStringWithAlphabet(24, SALT_ALPHABET);
    }
    if (!e.createData["name"]) {
      const oauthName =
        (e.oAuth2User && (e.oAuth2User.name || e.oAuth2User.username)) || "Utente SSO";
      e.createData["name"] = String(oauthName).slice(0, 100);
    }
  }

  e.next();

  if (e.record) {
    try {
      let changed = false;
      if (!e.record.getString("crypto_salt")) {
        e.record.set("crypto_salt", pbSecurity.randomStringWithAlphabet(24, SALT_ALPHABET));
        changed = true;
      }
      if (!e.record.getString("auth_method")) {
        e.record.set("auth_method", "oidc");
        changed = true;
      }
      if (changed) {
        e.app.save(e.record);
      }
    } catch {
      e.app.logger().error("Failed to ensure OIDC user crypto metadata", "userId", e.record.id);
    }
  }
}

function extractRawPat(e) {
  if (!e.request || !e.request.header) return "";
  const authHeader = String(e.request.header.get("Authorization") || "").trim();
  if (authHeader.startsWith("Bearer pke_pat_")) {
    return authHeader.slice(7).trim();
  }
  if (authHeader.startsWith("pke_pat_")) {
    return authHeader;
  }
  const patHeader = String(e.request.header.get("X-PocketExpense-PAT") || "").trim();
  if (patHeader.startsWith("pke_pat_")) {
    return patHeader;
  }
  return "";
}

function isTokenExpired(expiresAtRaw) {
  const clean = String(expiresAtRaw || "").trim();
  if (!clean) return false;
  const isoCandidate = clean.includes("T") ? clean : clean.replace(" ", "T");
  const parsed = Date.parse(isoCandidate);
  if (Number.isNaN(parsed)) return false;
  return parsed < Date.now();
}

function validatePatCreateRequest(e) {
  if (extractRawPat(e)) {
    return e.json(403, {
      message: "I Personal Access Token non possono creare o gestire altri token.",
    });
  }

  const tokenHash = String(e.record.getString("token_hash") || "").trim();
  if (!/^[a-f0-9]{64}$/.test(tokenHash) || tokenHash.startsWith("pke_pat_")) {
    return e.json(400, {
      message: "token_hash deve essere un digest SHA-256 esadecimale valido (64 caratteri).",
    });
  }

  const prefix = String(e.record.getString("token_prefix") || "").trim();
  if (prefix.length < 6 || prefix.length > 24) {
    return e.json(400, { message: "token_prefix non valido." });
  }

  e.record.set("revoked", false);
  return e.next();
}

function authenticatePatRequest(e, app, security, pbSecurity) {
  const rawToken = extractRawPat(e);
  if (!rawToken) {
    return e.next();
  }

  if (!/^pke_pat_[a-zA-Z0-9]{32,96}$/.test(rawToken)) {
    return e.json(401, { message: "Formato Personal Access Token non valido." });
  }

  const tokenHash = pbSecurity.sha256(rawToken);
  const matches = app.findRecordsByFilter(
    "personal_access_tokens",
    "token_hash = {:hash} && revoked = false",
    "",
    1,
    0,
    { hash: tokenHash },
  );

  if (!matches || matches.length === 0) {
    return e.json(401, { message: "Personal Access Token non valido o revocato." });
  }

  const pat = matches[0];
  if (isTokenExpired(pat.getString("expires_at"))) {
    return e.json(401, { message: "Personal Access Token scaduto." });
  }

  const method = e.request ? String(e.request.method || "GET").toUpperCase() : "GET";
  const reqPath = e.request && e.request.url ? String(e.request.url.path || "") : "";
  const isReadMethod = method === "GET" || method === "HEAD" || method === "OPTIONS";

  if (
    !isReadMethod &&
    (reqPath.startsWith("/api/collections/users") ||
      reqPath.startsWith("/api/collections/personal_access_tokens"))
  ) {
    return e.json(403, {
      message: "I Personal Access Token non possono modificare utenti o altri token.",
    });
  }

  const scope = String(pat.getString("scope") || "read_only");
  if (scope === "read_only" && !isReadMethod && reqPath !== "/api/pat/verify") {
    return e.json(403, {
      message: "Token in sola lettura: operazioni di scrittura non consentite.",
    });
  }

  const userId = String(pat.getString("user") || "");
  if (!security.isValidRecordId(userId)) {
    return e.json(401, { message: "Utente associato al token non valido." });
  }

  let userRecord = null;
  try {
    userRecord = app.findRecordById("users", userId);
  } catch {
    return e.json(401, { message: "Utente associato al token non trovato." });
  }

  e.auth = userRecord;

  try {
    pat.set("last_used_at", new Date().toISOString());
    app.save(pat);
  } catch {
    // Best-effort tracking of last_used_at
  }

  return e.next();
}

function handlePatVerifyRequest(e, security) {
  const user = e.auth;
  const userId = user ? String(user.id || "") : "";
  if (!security.isValidRecordId(userId)) {
    return e.json(401, { message: "Unauthorized" });
  }

  return e.json(200, {
    ok: true,
    userId,
    email: user.getString("email") || "",
    name: user.getString("name") || "",
    auth_method: user.getString("auth_method") || "password",
    crypto_salt: user.getString("crypto_salt") || "",
    e2ee_verifier: user.getString("e2ee_verifier") || "",
  });
}

module.exports = {
  configureOidcFromEnv,
  handleOAuth2AuthRequest,
  validatePatCreateRequest,
  authenticatePatRequest,
  handlePatVerifyRequest,
};
