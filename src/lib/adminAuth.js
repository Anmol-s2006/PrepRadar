import crypto from "crypto";

export function isAdminAuthorized(request) {
  const expected = (process.env.ADMIN_SECRET || "").trim();
  const provided = (request.headers.get("x-admin-secret") || "").trim();

  if (!expected || !provided) return false;

  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");

  if (expectedBuf.length !== providedBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}