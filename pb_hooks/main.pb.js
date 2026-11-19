/// <reference path="../pb_data/types.d.ts" />

onBootstrap((e) => {
  e.next();
  require(`${__hooks}/modules/securityMiddleware.js`).enforceDataDirPermissions($os);
  require(`${__hooks}/modules/patAuth.js`).configureOidcFromEnv($app, $os);
});

routerUse((e) => require(`${__hooks}/modules/securityMiddleware.js`).applySecurityHeaders(e));

routerUse((e) => {
  const security = require(`${__hooks}/modules/securityMiddleware.js`);
  return require(`${__hooks}/modules/patAuth.js`).authenticatePatRequest(e, $app, security, $security);
});

onRecordCreateRequest((e) => require(`${__hooks}/modules/securityMiddleware.js`).checkSignupAllowed(e, $os), "users");

onRecordAuthWithOAuth2Request((e) => {
  return require(`${__hooks}/modules/patAuth.js`).handleOAuth2AuthRequest(e, $os, $security);
}, "users");

onRecordAfterCreateSuccess((e) => {
  require(`${__hooks}/modules/userSeed.js`).seedDefaultUserData($app, e.record.id, $security);
  e.next();
}, "users");

onRecordCreateRequest((e) => require(`${__hooks}/modules/patAuth.js`).validatePatCreateRequest(e), "personal_access_tokens");

onRecordCreateRequest((e) => require(`${__hooks}/modules/userSeed.js`).applyRecurringRuleCreateDefaults(e), "recurring_rules");

cronAdd("process_recurring_rules", "15 0 * * *", () => {
  try {
    require(`${__hooks}/modules/recurringEngine.js`).processDueRecurringRules($app, {});
  } catch {
    $app.logger().error("Failed to run process_recurring_rules cron");
  }
});

routerAdd("POST", "/api/recurring/run-due", (e) => {
  const security = require(`${__hooks}/modules/securityMiddleware.js`);
  const userId = e.auth ? String(e.auth.id || "") : "";
  if (!security.isValidRecordId(userId)) return e.json(401, { message: "Unauthorized" });
  try {
    const body = (e.requestInfo() && e.requestInfo().body) || {};
    const rawRuleId = typeof body.ruleId === "string" ? body.ruleId.trim() : "";
    if (!security.isSafeRuleIdParam(rawRuleId)) return e.json(400, { message: "Invalid ruleId parameter" });
    return e.json(
      200,
      require(`${__hooks}/modules/recurringEngine.js`).processDueRecurringRules($app, {
        userId,
        ruleId: rawRuleId,
        requireUser: true,
      }),
    );
  } catch {
    $app.logger().error("Failed /api/recurring/run-due", "userId", userId);
    return e.json(500, { message: "Errore elaborazione ricorrenze" });
  }
}, $apis.requireAuth());

routerAdd("GET", "/api/pat/verify", (e) => {
  const security = require(`${__hooks}/modules/securityMiddleware.js`);
  return require(`${__hooks}/modules/patAuth.js`).handlePatVerifyRequest(e, security);
}, $apis.requireAuth());

routerAdd("POST", "/api/pat/verify", (e) => {
  const security = require(`${__hooks}/modules/securityMiddleware.js`);
  return require(`${__hooks}/modules/patAuth.js`).handlePatVerifyRequest(e, security);
}, $apis.requireAuth());
