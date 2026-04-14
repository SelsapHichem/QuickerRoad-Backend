class AppError extends Error {
  constructor(statusCode, code, message, details) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

function errorHandler(serviceName) {
  return (error, req, res, next) => {
    const statusCode = error.statusCode || 500;
    const payload = {
      service: serviceName,
      errorCode: error.code || "INTERNAL_ERROR",
      message: error.message || "Unexpected error",
      traceId: req.requestId
    };

    if (error.details) {
      payload.details = error.details;
    }

    if (statusCode >= 500) {
      console.error(`[${serviceName}]`, error);
    }

    res.status(statusCode).json(payload);
  };
}

module.exports = {
  AppError,
  errorHandler
};
