const {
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
const port = Number.parseInt(process.env["PAYMENT_SERVICE_PORT"] || env.ports.payment, 10);
app.listen(port, () => {
  console.log(`[payment] listening on ${port}`);
});
