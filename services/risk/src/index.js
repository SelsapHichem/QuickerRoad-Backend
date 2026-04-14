const {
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
const port = Number.parseInt(process.env["RISK_SERVICE_PORT"] || env.ports.risk, 10);
app.listen(port, () => {
  console.log(`[risk] listening on ${port}`);
});
