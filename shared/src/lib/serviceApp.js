const express = require("express");
const { errorHandler, AppError } = require("./errors");
const logger = require("./logger");

function createServiceApp(serviceName) {
  const app = express();
  const metrics = {
    startedAt: new Date().toISOString(),
    requestCount: 0
  };

  app.use(express.json());
  app.use((req, res, next) => {
    metrics.requestCount += 1;
    req.requestId = `${serviceName}-${Date.now()}-${metrics.requestCount}`;
    logger.info(serviceName, `${req.method} ${req.originalUrl}`, { requestId: req.requestId });
    next();
  });

  app.get("/health", (req, res) => {
    res.json({ service: serviceName, status: "ok" });
  });

  app.get("/metrics", (req, res) => {
    res.json({ service: serviceName, ...metrics });
  });

  return app;
}

function attachNotFoundAndErrors(app, serviceName) {
  app.use((req, res, next) => {
    next(new AppError(404, "NOT_FOUND", `Route ${req.method} ${req.originalUrl} was not found`));
  });
  app.use(errorHandler(serviceName));
}

module.exports = {
  createServiceApp,
  attachNotFoundAndErrors,
  AppError
};
