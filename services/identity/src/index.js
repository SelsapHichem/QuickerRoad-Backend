const {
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
const port = Number.parseInt(process.env["IDENTITY_SERVICE_PORT"] || env.ports.identity, 10);
app.listen(port, () => {
  console.log(`[identity] listening on ${port}`);
});
