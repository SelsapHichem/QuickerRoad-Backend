const {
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
const port = Number.parseInt(process.env["CLAIMS_SERVICE_PORT"] || env.ports.claims, 10);
app.listen(port, () => {
  console.log(`[claims] listening on ${port}`);
});
