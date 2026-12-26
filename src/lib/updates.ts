export function decodeUpdate(details: unknown) {
  if (!details || typeof details !== "object" || !("version" in details)) return null;
  const { version } = details;
  // Each of the last two components occupies exactly two decimal places in Android's code.
  if (typeof version !== "string" || !/^(0|[1-9]\d{0,5})(\.(0|[1-9]\d?)){2}$/.test(version)) return null;
  const [major, minor, patch] = version.split(".").map(Number);
  const code = major * 10000 + minor * 100 + patch;
  return code > 0 && code <= 2100000000 ? { version, code } : null;
}

export function offeredUpdate(details: unknown, installedCode: number) {
  const update = decodeUpdate(details);
  return update && update.code > installedCode ? update : null;
}
