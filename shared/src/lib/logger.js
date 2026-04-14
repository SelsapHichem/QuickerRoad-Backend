function log(level, serviceName, message, meta) {
  const parts = [new Date().toISOString(), `[${serviceName}]`, level.toUpperCase(), message];
  if (meta) {
    parts.push(JSON.stringify(meta));
  }
  console.log(parts.join(" "));
}

module.exports = {
  info(serviceName, message, meta) {
    log("info", serviceName, message, meta);
  },
  warn(serviceName, message, meta) {
    log("warn", serviceName, message, meta);
  },
  error(serviceName, message, meta) {
    log("error", serviceName, message, meta);
  }
};
