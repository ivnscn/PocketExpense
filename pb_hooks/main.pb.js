/// <reference path="../pb_data/types.d.ts" />

onBootstrap((e) => {
  e.next();
  const security = require(`${__hooks}/modules/securityMiddleware.js`);
  security.enforceDataDirPermissions($os);
});

routerUse((e) => {
  const security = require(`${__hooks}/modules/securityMiddleware.js`);
  return security.applySecurityHeaders(e);
});

onRecordCreateRequest((e) => {
  const security = require(`${__hooks}/modules/securityMiddleware.js`);
  return security.checkSignupAllowed(e, $os);
}, "users");

onRecordAfterCreateSuccess((e) => {
  const userSeed = require(`${__hooks}/modules/userSeed.js`);
  userSeed.seedDefaultUserData($app, e.record.id);
  e.next();
}, "users");

onRecordCreateRequest((e) => {
  const userSeed = require(`${__hooks}/modules/userSeed.js`);
  return userSeed.applyRecurringRuleCreateDefaults(e);
}, "recurring_rules");

cronAdd("process_recurring_rules", "15 0 * * *", () => {
  try {
    const engine = require(`${__hooks}/modules/recurringEngine.js`);
    engine.processDueRecurringRules($app, {});
  } catch {
    $app.logger().error("Failed to run process_recurring_rules cron");
  }
});

routerAdd(
  "POST",
  "/api/recurring/run-due",
  (e) => {
    const security = require(`${__hooks}/modules/securityMiddleware.js`);
    const userId = e.auth ? String(e.auth.id || "") : "";
    if (!security.isValidRecordId(userId)) {
      return e.json(401, { message: "Unauthorized" });
    }

    try {
      const info = e.requestInfo();
      const body = info && info.body ? info.body : {};
      const rawRuleId = typeof body.ruleId === "string" ? body.ruleId.trim() : "";

      if (!security.isSafeRuleIdParam(rawRuleId)) {
        return e.json(400, { message: "Invalid ruleId parameter" });
      }

      const engine = require(`${__hooks}/modules/recurringEngine.js`);
      const result = engine.processDueRecurringRules($app, {
        userId,
        ruleId: rawRuleId,
        requireUser: true,
      });
      return e.json(200, result);
    } catch {
      $app.logger().error("Failed /api/recurring/run-due", "userId", userId);
      return e.json(500, { message: "Errore elaborazione ricorrenze" });
    }
  },
  $apis.requireAuth(),
);
