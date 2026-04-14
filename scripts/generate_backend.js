const fs = require("fs");
const path = require("path");

const root = process.cwd();

function writeFile(relativePath, content) {
  const fullPath = path.join(root, relativePath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content);
}

const files = {
  "shared/src/config/env.js": `const path = require("path");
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
  identity: process.env.IDENTITY_SERVICE_URL || \`http://localhost:\${ports.identity}\`,
  shipment: process.env.SHIPMENT_SERVICE_URL || \`http://localhost:\${ports.shipment}\`,
  payment: process.env.PAYMENT_SERVICE_URL || \`http://localhost:\${ports.payment}\`,
  insurance: process.env.INSURANCE_SERVICE_URL || \`http://localhost:\${ports.insurance}\`,
  tracking: process.env.TRACKING_SERVICE_URL || \`http://localhost:\${ports.tracking}\`,
  delivery: process.env.DELIVERY_SERVICE_URL || \`http://localhost:\${ports.delivery}\`,
  claims: process.env.CLAIMS_SERVICE_URL || \`http://localhost:\${ports.claims}\`,
  risk: process.env.RISK_SERVICE_URL || \`http://localhost:\${ports.risk}\`,
  matching: process.env.MATCHING_SERVICE_URL || \`http://localhost:\${ports.matching}\`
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
`,
  "shared/src/lib/errors.js": `class AppError extends Error {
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
      console.error(\`[\${serviceName}]\`, error);
    }

    res.status(statusCode).json(payload);
  };
}

module.exports = {
  AppError,
  errorHandler
};
`,
  "shared/src/lib/fileStore.js": `const fs = require("fs");
const path = require("path");
const { env } = require("../config/env");

class FileStore {
  constructor(serviceName) {
    this.filePath = path.join(env.dataDir, \`\${serviceName}.json\`);
  }

  async ensure() {
    await fs.promises.mkdir(path.dirname(this.filePath), { recursive: true });
    try {
      await fs.promises.access(this.filePath);
    } catch {
      await fs.promises.writeFile(this.filePath, JSON.stringify({}, null, 2));
    }
  }

  async read() {
    await this.ensure();
    const raw = await fs.promises.readFile(this.filePath, "utf8");
    return raw ? JSON.parse(raw) : {};
  }

  async write(data) {
    await this.ensure();
    await fs.promises.writeFile(this.filePath, JSON.stringify(data, null, 2));
  }

  async list(collection) {
    const db = await this.read();
    return db[collection] || [];
  }

  async get(collection, id) {
    const list = await this.list(collection);
    return list.find((item) => item.id === id) || null;
  }

  async insert(collection, value) {
    const db = await this.read();
    db[collection] = db[collection] || [];
    db[collection].push(value);
    await this.write(db);
    return value;
  }

  async update(collection, id, updater) {
    const db = await this.read();
    db[collection] = db[collection] || [];
    const index = db[collection].findIndex((item) => item.id === id);
    if (index === -1) {
      return null;
    }

    const current = db[collection][index];
    const next = typeof updater === "function" ? updater(current) : { ...current, ...updater };
    db[collection][index] = next;
    await this.write(db);
    return next;
  }
}

module.exports = { FileStore };
`,
  "shared/src/lib/state/shipmentState.js": `const transitions = {
  CREATED: ["MATCHED"],
  MATCHED: ["FUNDED"],
  FUNDED: ["IN_TRANSIT"],
  IN_TRANSIT: ["DELIVERED"],
  DELIVERED: ["VERIFIED"],
  VERIFIED: ["CLOSED"]
};

function assertTransition(current, next) {
  const allowed = transitions[current] || [];
  if (!allowed.includes(next)) {
    throw new Error(\`INVALID_STATE_TRANSITION:\${current}->\${next}\`);
  }
}

module.exports = {
  transitions,
  assertTransition
};
`,
  "shared/src/lib/auth.js": `const jwt = require("jsonwebtoken");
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
`,
  "shared/src/lib/serviceApp.js": `const express = require("express");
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
    req.requestId = \`\${serviceName}-\${Date.now()}-\${metrics.requestCount}\`;
    logger.info(serviceName, \`\${req.method} \${req.originalUrl}\`, { requestId: req.requestId });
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
    next(new AppError(404, "NOT_FOUND", \`Route \${req.method} \${req.originalUrl} was not found\`));
  });
  app.use(errorHandler(serviceName));
}

module.exports = {
  createServiceApp,
  attachNotFoundAndErrors,
  AppError
};
`,
  "shared/src/index.js": `const { env } = require("./config/env");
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
`
};

for (const [relativePath, content] of Object.entries(files)) {
  writeFile(relativePath, content);
}

const services = [
  { key: "identity", portEnv: "IDENTITY_SERVICE_PORT", collection: "users" },
  { key: "shipment", portEnv: "SHIPMENT_SERVICE_PORT", collection: "shipments" },
  { key: "payment", portEnv: "PAYMENT_SERVICE_PORT", collection: "payments" },
  { key: "insurance", portEnv: "INSURANCE_SERVICE_PORT", collection: "policies" },
  { key: "tracking", portEnv: "TRACKING_SERVICE_PORT", collection: "tracking_events" },
  { key: "delivery", portEnv: "DELIVERY_SERVICE_PORT", collection: "deliveries" },
  { key: "claims", portEnv: "CLAIMS_SERVICE_PORT", collection: "claims" },
  { key: "risk", portEnv: "RISK_SERVICE_PORT", collection: "risk_assessments" },
  { key: "matching", portEnv: "MATCHING_SERVICE_PORT", collection: "matches" }
];

function baseServicePackage(name) {
  return `{
  "name": "@quickerroad/${name}",
  "version": "1.0.0",
  "main": "src/index.js",
  "type": "commonjs",
  "scripts": {
    "dev": "node src/index.js",
    "check": "node --check src/index.js"
  },
  "dependencies": {
    "@quickerroad/shared": "file:../../shared",
    "express": "^5.1.0"
  }
}
`;
}

for (const svc of services) {
  writeFile(`services/${svc.key}/package.json`, baseServicePackage(svc.key));
}

writeFile(
  "services/identity/src/index.js",
  `const {
  createServiceApp,
  attachNotFoundAndErrors,
  FileStore,
  createId,
  AppError,
  signToken,
  env
} = require("@quickerroad/shared");

const serviceName = "identity";
const app = createServiceApp(serviceName);
const store = new FileStore(serviceName);

app.post("/users", async (req, res, next) => {
  try {
    const { email, role = "sender", password = "not-stored", kycStatus = "PENDING" } = req.body || {};
    if (!email) {
      throw new AppError(400, "VALIDATION_ERROR", "email is required");
    }

    const user = {
      id: createId("usr"),
      email,
      role,
      passwordHint: password.length,
      kycStatus,
      createdAt: new Date().toISOString()
    };
    await store.insert("users", user);
    const token = signToken({ sub: user.id, role: user.role, email: user.email });
    res.status(201).json({ user, token });
  } catch (error) {
    next(error);
  }
});

app.get("/users", async (req, res, next) => {
  try {
    const users = await store.list("users");
    res.json(users);
  } catch (error) {
    next(error);
  }
});

app.patch("/users/:id/kyc", async (req, res, next) => {
  try {
    const { kycStatus } = req.body || {};
    if (!kycStatus) {
      throw new AppError(400, "VALIDATION_ERROR", "kycStatus is required");
    }
    const updated = await store.update("users", req.params.id, (current) => ({ ...current, kycStatus }));
    if (!updated) {
      throw new AppError(404, "NOT_FOUND", "user not found");
    }
    res.json(updated);
  } catch (error) {
    next(error);
  }
});

attachNotFoundAndErrors(app, serviceName);
const port = Number.parseInt(process.env[\"IDENTITY_SERVICE_PORT\"] || env.ports.identity, 10);
app.listen(port, () => {
  console.log(\`[identity] listening on \${port}\`);
});
`
);

writeFile(
  "services/shipment/src/index.js",
  `const {
  createServiceApp,
  attachNotFoundAndErrors,
  FileStore,
  createId,
  AppError,
  shipmentState,
  publish,
  env
} = require("@quickerroad/shared");

const serviceName = "shipment";
const app = createServiceApp(serviceName);
const store = new FileStore(serviceName);

app.post("/shipments", async (req, res, next) => {
  try {
    const { origin, destination, value = 0, senderId = null } = req.body || {};
    if (!origin || !destination) {
      throw new AppError(400, "VALIDATION_ERROR", "origin and destination are required");
    }
    const shipment = {
      id: createId("shp"),
      origin,
      destination,
      senderId,
      value: Number(value),
      status: "CREATED",
      history: [{ status: "CREATED", at: new Date().toISOString() }],
      createdAt: new Date().toISOString()
    };
    await store.insert("shipments", shipment);
    res.status(201).json(shipment);
  } catch (error) {
    next(error);
  }
});

app.get("/shipments", async (req, res, next) => {
  try {
    const shipments = await store.list("shipments");
    res.json(shipments);
  } catch (error) {
    next(error);
  }
});

app.get("/shipments/:id", async (req, res, next) => {
  try {
    const shipment = await store.get("shipments", req.params.id);
    if (!shipment) {
      throw new AppError(404, "NOT_FOUND", "shipment not found");
    }
    res.json(shipment);
  } catch (error) {
    next(error);
  }
});

app.patch("/shipments/:id/status", async (req, res, next) => {
  try {
    const { status } = req.body || {};
    if (!status) {
      throw new AppError(400, "VALIDATION_ERROR", "status is required");
    }

    const updated = await store.update("shipments", req.params.id, (current) => {
      shipmentState.assertTransition(current.status, status);
      const history = current.history || [];
      return { ...current, status, history: [...history, { status, at: new Date().toISOString() }] };
    });

    if (!updated) {
      throw new AppError(404, "NOT_FOUND", "shipment not found");
    }

    await publish(serviceName, "shipment.status_changed", {
      shipmentId: updated.id,
      status: updated.status
    });
    res.json(updated);
  } catch (error) {
    if (String(error.message || "").startsWith("INVALID_STATE_TRANSITION")) {
      return next(new AppError(409, "INVALID_STATE_TRANSITION", error.message));
    }
    next(error);
  }
});

app.post("/internal/events/payment-confirmed", async (req, res, next) => {
  try {
    const { payload = {} } = req.body || {};
    const { shipmentId, paymentId } = payload;
    if (!shipmentId) {
      throw new AppError(400, "VALIDATION_ERROR", "shipmentId is required");
    }

    const updated = await store.update("shipments", shipmentId, (current) => {
      let nextStatus = current.status;
      if (current.status === "MATCHED") {
        nextStatus = "FUNDED";
      }
      const history = current.history || [];
      return {
        ...current,
        paymentId: paymentId || current.paymentId || null,
        status: nextStatus,
        history: [...history, { status: nextStatus, at: new Date().toISOString(), reason: "payment.confirmed" }]
      };
    });

    if (!updated) {
      throw new AppError(404, "NOT_FOUND", "shipment not found for payment event");
    }
    res.json({ processed: true, shipmentId: updated.id, status: updated.status });
  } catch (error) {
    next(error);
  }
});

app.post("/internal/events/delivery-completed", async (req, res, next) => {
  try {
    const { payload = {} } = req.body || {};
    const { shipmentId } = payload;
    const updated = await store.update("shipments", shipmentId, (current) => {
      let nextStatus = current.status;
      if (current.status === "IN_TRANSIT") {
        nextStatus = "DELIVERED";
      }
      const history = current.history || [];
      return {
        ...current,
        status: nextStatus,
        history: [...history, { status: nextStatus, at: new Date().toISOString(), reason: "delivery.completed" }]
      };
    });
    if (!updated) {
      throw new AppError(404, "NOT_FOUND", "shipment not found for delivery event");
    }
    res.json({ processed: true, shipmentId: updated.id, status: updated.status });
  } catch (error) {
    next(error);
  }
});

attachNotFoundAndErrors(app, serviceName);
const port = Number.parseInt(process.env[\"SHIPMENT_SERVICE_PORT\"] || env.ports.shipment, 10);
app.listen(port, () => {
  console.log(\`[shipment] listening on \${port}\`);
});
`
);

writeFile(
  "services/payment/src/index.js",
  `const {
  createServiceApp,
  attachNotFoundAndErrors,
  FileStore,
  createId,
  AppError,
  publish,
  env
} = require("@quickerroad/shared");

const serviceName = "payment";
const app = createServiceApp(serviceName);
const store = new FileStore(serviceName);

app.post("/payments", async (req, res, next) => {
  try {
    const { shipmentId, amount, currency = "USD" } = req.body || {};
    if (!shipmentId || !amount) {
      throw new AppError(400, "VALIDATION_ERROR", "shipmentId and amount are required");
    }
    const payment = {
      id: createId("pay"),
      shipmentId,
      amount: Number(amount),
      currency,
      status: "CREATED",
      createdAt: new Date().toISOString()
    };
    await store.insert("payments", payment);
    res.status(201).json(payment);
  } catch (error) {
    next(error);
  }
});

app.post("/payments/:id/confirm", async (req, res, next) => {
  try {
    const payment = await store.update("payments", req.params.id, {
      status: "CONFIRMED",
      confirmedAt: new Date().toISOString()
    });
    if (!payment) {
      throw new AppError(404, "NOT_FOUND", "payment not found");
    }
    await publish(serviceName, "payment.confirmed", {
      paymentId: payment.id,
      shipmentId: payment.shipmentId,
      amount: payment.amount
    });
    res.json(payment);
  } catch (error) {
    next(error);
  }
});

app.get("/payments", async (req, res, next) => {
  try {
    const payments = await store.list("payments");
    res.json(payments);
  } catch (error) {
    next(error);
  }
});

attachNotFoundAndErrors(app, serviceName);
const port = Number.parseInt(process.env[\"PAYMENT_SERVICE_PORT\"] || env.ports.payment, 10);
app.listen(port, () => {
  console.log(\`[payment] listening on \${port}\`);
});
`
);

writeFile(
  "services/insurance/src/index.js",
  `const {
  createServiceApp,
  attachNotFoundAndErrors,
  FileStore,
  createId,
  AppError,
  env
} = require("@quickerroad/shared");

const serviceName = "insurance";
const app = createServiceApp(serviceName);
const store = new FileStore(serviceName);

app.post("/quotes", async (req, res, next) => {
  try {
    const { shipmentValue } = req.body || {};
    if (!shipmentValue) {
      throw new AppError(400, "VALIDATION_ERROR", "shipmentValue is required");
    }
    const premium = Number(shipmentValue) * 0.01;
    res.json({ shipmentValue: Number(shipmentValue), premium, currency: "USD" });
  } catch (error) {
    next(error);
  }
});

app.post("/policies", async (req, res, next) => {
  try {
    const { shipmentId, premium } = req.body || {};
    if (!shipmentId || !premium) {
      throw new AppError(400, "VALIDATION_ERROR", "shipmentId and premium are required");
    }
    const policy = {
      id: createId("pol"),
      shipmentId,
      premium: Number(premium),
      status: "ACTIVE",
      createdAt: new Date().toISOString()
    };
    await store.insert("policies", policy);
    res.status(201).json(policy);
  } catch (error) {
    next(error);
  }
});

app.get("/policies", async (req, res, next) => {
  try {
    const policies = await store.list("policies");
    res.json(policies);
  } catch (error) {
    next(error);
  }
});

attachNotFoundAndErrors(app, serviceName);
const port = Number.parseInt(process.env[\"INSURANCE_SERVICE_PORT\"] || env.ports.insurance, 10);
app.listen(port, () => {
  console.log(\`[insurance] listening on \${port}\`);
});
`
);

writeFile(
  "services/tracking/src/index.js",
  `const {
  createServiceApp,
  attachNotFoundAndErrors,
  FileStore,
  createId,
  AppError,
  env
} = require("@quickerroad/shared");

const serviceName = "tracking";
const app = createServiceApp(serviceName);
const store = new FileStore(serviceName);

app.post("/events", async (req, res, next) => {
  try {
    const { shipmentId, location, status } = req.body || {};
    if (!shipmentId || !location || !status) {
      throw new AppError(400, "VALIDATION_ERROR", "shipmentId, location and status are required");
    }
    const event = {
      id: createId("trk"),
      shipmentId,
      location,
      status,
      recordedAt: new Date().toISOString()
    };
    await store.insert("events", event);
    res.status(201).json(event);
  } catch (error) {
    next(error);
  }
});

app.post("/internal/events/shipment-status-changed", async (req, res, next) => {
  try {
    const { payload = {} } = req.body || {};
    const { shipmentId, status } = payload;
    if (!shipmentId || !status) {
      throw new AppError(400, "VALIDATION_ERROR", "shipmentId and status are required");
    }
    const event = {
      id: createId("trk"),
      shipmentId,
      status,
      location: "SYSTEM_EVENT",
      recordedAt: new Date().toISOString()
    };
    await store.insert("events", event);
    res.json({ processed: true, eventId: event.id });
  } catch (error) {
    next(error);
  }
});

app.get("/events/:shipmentId", async (req, res, next) => {
  try {
    const events = await store.list("events");
    res.json(events.filter((item) => item.shipmentId === req.params.shipmentId));
  } catch (error) {
    next(error);
  }
});

attachNotFoundAndErrors(app, serviceName);
const port = Number.parseInt(process.env[\"TRACKING_SERVICE_PORT\"] || env.ports.tracking, 10);
app.listen(port, () => {
  console.log(\`[tracking] listening on \${port}\`);
});
`
);

writeFile(
  "services/delivery/src/index.js",
  `const {
  createServiceApp,
  attachNotFoundAndErrors,
  FileStore,
  createId,
  AppError,
  publish,
  env
} = require("@quickerroad/shared");

const serviceName = "delivery";
const app = createServiceApp(serviceName);
const store = new FileStore(serviceName);

app.post("/jobs", async (req, res, next) => {
  try {
    const { shipmentId, courier } = req.body || {};
    if (!shipmentId || !courier) {
      throw new AppError(400, "VALIDATION_ERROR", "shipmentId and courier are required");
    }
    const job = {
      id: createId("dlv"),
      shipmentId,
      courier,
      status: "SCHEDULED",
      createdAt: new Date().toISOString()
    };
    await store.insert("jobs", job);
    res.status(201).json(job);
  } catch (error) {
    next(error);
  }
});

app.post("/jobs/:id/complete", async (req, res, next) => {
  try {
    const job = await store.update("jobs", req.params.id, {
      status: "COMPLETED",
      completedAt: new Date().toISOString()
    });
    if (!job) {
      throw new AppError(404, "NOT_FOUND", "delivery job not found");
    }
    await publish(serviceName, "delivery.completed", {
      deliveryJobId: job.id,
      shipmentId: job.shipmentId
    });
    res.json(job);
  } catch (error) {
    next(error);
  }
});

app.get("/jobs", async (req, res, next) => {
  try {
    const jobs = await store.list("jobs");
    res.json(jobs);
  } catch (error) {
    next(error);
  }
});

attachNotFoundAndErrors(app, serviceName);
const port = Number.parseInt(process.env[\"DELIVERY_SERVICE_PORT\"] || env.ports.delivery, 10);
app.listen(port, () => {
  console.log(\`[delivery] listening on \${port}\`);
});
`
);

writeFile(
  "services/claims/src/index.js",
  `const {
  createServiceApp,
  attachNotFoundAndErrors,
  FileStore,
  createId,
  AppError,
  env
} = require("@quickerroad/shared");

const serviceName = "claims";
const app = createServiceApp(serviceName);
const store = new FileStore(serviceName);

app.post("/claims", async (req, res, next) => {
  try {
    const { shipmentId, reason, amount } = req.body || {};
    if (!shipmentId || !reason || !amount) {
      throw new AppError(400, "VALIDATION_ERROR", "shipmentId, reason and amount are required");
    }
    const claim = {
      id: createId("clm"),
      shipmentId,
      reason,
      amount: Number(amount),
      status: "OPEN",
      createdAt: new Date().toISOString()
    };
    await store.insert("claims", claim);
    res.status(201).json(claim);
  } catch (error) {
    next(error);
  }
});

app.patch("/claims/:id", async (req, res, next) => {
  try {
    const { status } = req.body || {};
    if (!status) {
      throw new AppError(400, "VALIDATION_ERROR", "status is required");
    }
    const updated = await store.update("claims", req.params.id, { status });
    if (!updated) {
      throw new AppError(404, "NOT_FOUND", "claim not found");
    }
    res.json(updated);
  } catch (error) {
    next(error);
  }
});

app.get("/claims", async (req, res, next) => {
  try {
    const claims = await store.list("claims");
    res.json(claims);
  } catch (error) {
    next(error);
  }
});

attachNotFoundAndErrors(app, serviceName);
const port = Number.parseInt(process.env[\"CLAIMS_SERVICE_PORT\"] || env.ports.claims, 10);
app.listen(port, () => {
  console.log(\`[claims] listening on \${port}\`);
});
`
);

writeFile(
  "services/risk/src/index.js",
  `const {
  createServiceApp,
  attachNotFoundAndErrors,
  FileStore,
  createId,
  AppError,
  env
} = require("@quickerroad/shared");

const serviceName = "risk";
const app = createServiceApp(serviceName);
const store = new FileStore(serviceName);

app.post("/assessments", async (req, res, next) => {
  try {
    const { shipmentId, cargoValue = 0, routeComplexity = "MEDIUM" } = req.body || {};
    if (!shipmentId) {
      throw new AppError(400, "VALIDATION_ERROR", "shipmentId is required");
    }

    const valueScore = Number(cargoValue) > 100000 ? 2 : Number(cargoValue) > 20000 ? 1 : 0;
    const routeScore = routeComplexity === "HIGH" ? 2 : routeComplexity === "MEDIUM" ? 1 : 0;
    const score = valueScore + routeScore;
    const level = score >= 3 ? "HIGH" : score >= 2 ? "MEDIUM" : "LOW";

    const assessment = {
      id: createId("rsk"),
      shipmentId,
      cargoValue: Number(cargoValue),
      routeComplexity,
      score,
      level,
      createdAt: new Date().toISOString()
    };
    await store.insert("assessments", assessment);
    res.status(201).json(assessment);
  } catch (error) {
    next(error);
  }
});

app.get("/assessments", async (req, res, next) => {
  try {
    const assessments = await store.list("assessments");
    res.json(assessments);
  } catch (error) {
    next(error);
  }
});

attachNotFoundAndErrors(app, serviceName);
const port = Number.parseInt(process.env[\"RISK_SERVICE_PORT\"] || env.ports.risk, 10);
app.listen(port, () => {
  console.log(\`[risk] listening on \${port}\`);
});
`
);

writeFile(
  "services/matching/src/index.js",
  `const {
  createServiceApp,
  attachNotFoundAndErrors,
  FileStore,
  createId,
  AppError,
  env
} = require("@quickerroad/shared");

const serviceName = "matching";
const app = createServiceApp(serviceName);
const store = new FileStore(serviceName);

app.post("/matches", async (req, res, next) => {
  try {
    const { shipmentId, carrierId, score = 0 } = req.body || {};
    if (!shipmentId || !carrierId) {
      throw new AppError(400, "VALIDATION_ERROR", "shipmentId and carrierId are required");
    }
    const match = {
      id: createId("mtc"),
      shipmentId,
      carrierId,
      score: Number(score),
      status: "PROPOSED",
      createdAt: new Date().toISOString()
    };
    await store.insert("matches", match);
    res.status(201).json(match);
  } catch (error) {
    next(error);
  }
});

app.patch("/matches/:id/accept", async (req, res, next) => {
  try {
    const updated = await store.update("matches", req.params.id, {
      status: "ACCEPTED",
      acceptedAt: new Date().toISOString()
    });
    if (!updated) {
      throw new AppError(404, "NOT_FOUND", "match not found");
    }
    res.json(updated);
  } catch (error) {
    next(error);
  }
});

app.get("/matches", async (req, res, next) => {
  try {
    const matches = await store.list("matches");
    res.json(matches);
  } catch (error) {
    next(error);
  }
});

attachNotFoundAndErrors(app, serviceName);
const port = Number.parseInt(process.env[\"MATCHING_SERVICE_PORT\"] || env.ports.matching, 10);
app.listen(port, () => {
  console.log(\`[matching] listening on \${port}\`);
});
`
);

console.log("Backend scaffolding generated.");
