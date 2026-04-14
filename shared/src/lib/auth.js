const jwt = require("jsonwebtoken");
const { env } = require("../config/env");
const { AppError } = require("./errors");

function signToken(payload) {
  return jwt.sign(payload, env.jwtSecret, { expiresIn: "12h" });
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    return next(new AppError(401, "UNAUTHORIZED", "Missing bearer token"));
  }

  try {
    req.user = jwt.verify(token, env.jwtSecret);
    return next();
  } catch {
    return next(new AppError(401, "INVALID_TOKEN", "Token verification failed"));
  }
}

module.exports = {
  signToken,
  requireAuth
};
