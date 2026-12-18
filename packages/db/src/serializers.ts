/**
 * Drizzle's postgres-js driver replaces postgres.js's date/time serializers with
 * identity functions (`drizzle-orm/postgres-js/driver.js`) so its typed column
 * encoders can own the conversion. Raw SQL passed to `db.execute(sql`...`)`
 * has no column encoder, so a JS `Date` reaches postgres.js unconverted and
 * `Buffer.byteLength` throws:
 *
 *   TypeError [ERR_INVALID_ARG_TYPE]: The "string" argument must be of type
 *   string or an instance of Buffer or ArrayBuffer. Received an instance of Date
 *
 * These are the scalar date/time OIDs used by this app. Drizzle already
 * encodes typed column values to strings, so passing strings through unchanged
 * keeps normal queries behavior-identical while making raw Date parameters safe.
 */
export const SCALAR_DATE_TIME_OIDS = ["1082", "1083", "1114", "1184"] as const;

export function dateTimeWireSerializer(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" || value === null || value === undefined) return value;
  return value;
}
