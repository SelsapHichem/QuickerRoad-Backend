const {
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
const port = Number.parseInt(process.env["INSURANCE_SERVICE_PORT"] || env.ports.insurance, 10);
app.listen(port, () => {
  console.log(`[insurance] listening on ${port}`);
});
