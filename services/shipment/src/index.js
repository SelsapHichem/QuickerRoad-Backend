const {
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
const port = Number.parseInt(process.env["SHIPMENT_SERVICE_PORT"] || env.ports.shipment, 10);
app.listen(port, () => {
  console.log(`[shipment] listening on ${port}`);
});
