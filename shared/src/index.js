const { env } = require("./config/env");
const { AppError, errorHandler } = require("./lib/errors");
const { FileStore } = require("./lib/fileStore");
const { createId } = require("./lib/ids");
const logger = require("./lib/logger");
const { signToken, requireAuth } = require("./lib/auth");
const { publish } = require("./lib/eventBus");
const { createServiceApp, attachNotFoundAndErrors } = require("./lib/serviceApp");
const shipmentState = require("./lib/state/shipmentState");

module.exports = {
  env,
  AppError,
  errorHandler,
  FileStore,
  createId,
  logger,
  signToken,
  requireAuth,
  publish,
  createServiceApp,
  attachNotFoundAndErrors,
  shipmentState
};
