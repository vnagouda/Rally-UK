import { customType } from "drizzle-orm/pg-core";

export const citext = customType<{ data: string }>({
  dataType() {
    return "citext";
  },
});

export const tstzrange = customType<{ data: [Date, Date] | string; driverData: string }>({
  dataType() {
    return "tstzrange";
  },
  toDriver(val: [Date, Date] | string): string {
    if (typeof val === "string") return val;
    return `[${val[0].toISOString()},${val[1].toISOString()})`;
  },
  fromDriver(val: string): [Date, Date] {
    const matches = val.match(/[\[\(](.*?),(.*?)[\]\)]/);
    if (!matches || !matches[1] || !matches[2]) {
      return [new Date(0), new Date(0)];
    }
    return [new Date(matches[1]), new Date(matches[2])];
  },
});

export const geography = customType<{ data: { longitude: number; latitude: number } | string; driverData: string }>({
  dataType() {
    return "geography(Point, 4326)";
  },
  toDriver(val: { longitude: number; latitude: number } | string): string {
    if (typeof val === "string") return val;
    return `SRID=4326;POINT(${val.longitude} ${val.latitude})`;
  },
  fromDriver(val: string): { longitude: number; latitude: number } {
    if (typeof val === "string") {
      const match = val.match(/POINT\s*\(\s*([-\d.]+)\s+([-\d.]+)\s*\)/i);
      if (match && match[1] && match[2]) {
        return { longitude: parseFloat(match[1]), latitude: parseFloat(match[2]) };
      }
    }
    return { longitude: 0, latitude: 0 };
  },
});

export const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
  toDriver(val: Buffer): Buffer {
    return val;
  },
  fromDriver(val: Buffer): Buffer {
    return val;
  },
});

