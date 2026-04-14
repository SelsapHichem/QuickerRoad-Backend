const {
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
const port = Number.parseInt(process.env["MATCHING_SERVICE_PORT"] || env.ports.matching, 10);
app.listen(port, () => {
  console.log(`[matching] listening on ${port}`);
});
