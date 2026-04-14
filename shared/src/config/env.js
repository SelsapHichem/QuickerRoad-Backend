const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(process.cwd(), ".env") });

function toInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

const ports = {
  gateway: toInt(process.env.GATEWAY_PORT, 3000),
  identity: toInt(process.env.IDENTITY_SERVICE_PORT, 3001),
  shipment: toInt(process.env.SHIPMENT_SERVICE_PORT, 3002),
  payment: toInt(process.env.PAYMENT_SERVICE_PORT, 3003),
  insurance: toInt(process.env.INSURANCE_SERVICE_PORT, 3004),
  tracking: toInt(process.env.TRACKING_SERVICE_PORT, 3005),
  delivery: toInt(process.env.DELIVERY_SERVICE_PORT, 3006),
  claims: toInt(process.env.CLAIMS_SERVICE_PORT, 3007),
  risk: toInt(process.env.RISK_SERVICE_PORT, 3008),
  matching: toInt(process.env.MATCHING_SERVICE_PORT, 3009)
};

const services = {
  identity: process.env.IDENTITY_SERVICE_URL || `http://localhost:${ports.identity}`,
  shipment: process.env.SHIPMENT_SERVICE_URL || `http://localhost:${ports.shipment}`,
  payment: process.env.PAYMENT_SERVICE_URL || `http://localhost:${ports.payment}`,
  insurance: process.env.INSURANCE_SERVICE_URL || `http://localhost:${ports.insurance}`,
  tracking: process.env.TRACKING_SERVICE_URL || `http://localhost:${ports.tracking}`,
  delivery: process.env.DELIVERY_SERVICE_URL || `http://localhost:${ports.delivery}`,
  claims: process.env.CLAIMS_SERVICE_URL || `http://localhost:${ports.claims}`,
  risk: process.env.RISK_SERVICE_URL || `http://localhost:${ports.risk}`,
  matching: process.env.MATCHING_SERVICE_URL || `http://localhost:${ports.matching}`
};

module.exports = {
  env: {
    nodeEnv: process.env.NODE_ENV || "development",
    jwtSecret: process.env.JWT_SECRET || "supersecret",
    dataDir: path.resolve(process.cwd(), "data"),
    ports,
    services
  }
};
