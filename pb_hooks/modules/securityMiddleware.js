/**
 * Security middleware & request parameter guards for PocketBase JSVM.
 */

function enforceDataDirPermissions(os) {
  try {
    os.chmod("/pb/pb_data", 0o700);
  } catch {
    // Ignore when running outside Docker container layout
  }
}

function applySecurityHeaders(e) {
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
}

function checkSignupAllowed(e, os) {
  const disableSignup =
    String(os.getenv("DISABLE_SIGNUP") || "")
      .trim()
      .toLowerCase() === "true";

  if (disableSignup && !e.hasSuperuserAuth()) {
    return e.json(403, { message: "Public registration is disabled." });
  }

  return e.next();
}

function isValidRecordId(id) {
  return typeof id === "string" && /^[a-z0-9]{15}$/.test(id);
}

function isSafeRuleIdParam(rawRuleId) {
  if (!rawRuleId) return true;
  if (
    rawRuleId.includes("..") ||
    rawRuleId.includes("/") ||
    rawRuleId.includes("\\") ||
    rawRuleId.includes("\0")
  ) {
    return false;
  }
  return isValidRecordId(rawRuleId);
}

module.exports = {
  enforceDataDirPermissions,
  applySecurityHeaders,
  checkSignupAllowed,
  isValidRecordId,
  isSafeRuleIdParam,
};
