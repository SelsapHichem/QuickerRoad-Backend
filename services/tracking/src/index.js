const {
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
const port = Number.parseInt(process.env["TRACKING_SERVICE_PORT"] || env.ports.tracking, 10);
app.listen(port, () => {
  console.log(`[tracking] listening on ${port}`);
});
