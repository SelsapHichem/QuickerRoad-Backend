const {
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
const port = Number.parseInt(process.env["DELIVERY_SERVICE_PORT"] || env.ports.delivery, 10);
app.listen(port, () => {
  console.log(`[delivery] listening on ${port}`);
});
