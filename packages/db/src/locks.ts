import { sql } from "drizzle-orm";

/**
 * Advisory Lock for Facility Slot Mutations (G-07)
 * Uses PostgreSQL's pg_advisory_xact_lock with 64-bit hashtextextended
 * to serialize concurrent hold and booking attempts on the same facility.
 */
export function acquireFacilityLockSql(facilityId: string) {
  return sql`SELECT pg_advisory_xact_lock(hashtextextended(${facilityId}::text, 0));`;
}

export async function acquireFacilityLock<T = void>(
  clientOrTx: { execute: (query: any) => Promise<any> },
  facilityId: string,
  callback?: () => Promise<T>
): Promise<T | void> {
  await clientOrTx.execute(acquireFacilityLockSql(facilityId));
  if (callback) {
    return await callback();
  }
}

