const fs = require("fs");
const path = require("path");
const { env } = require("../config/env");

class FileStore {
  constructor(serviceName) {
    this.filePath = path.join(env.dataDir, `${serviceName}.json`);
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
