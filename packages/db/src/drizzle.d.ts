declare module "drizzle-orm" {
  export interface SQL<T = unknown> {
    _type: T;
  }
  export interface SQLWrapper {
    getSQL(): SQL;
  }
  export function sql(strings: TemplateStringsArray, ...params: any[]): SQL;
  export namespace sql {
    export function raw(query: string): SQL;
  }
}

declare module "drizzle-orm/pg-core" {
  export interface PgColumn<T = any> {
    notNull(): PgColumn<T>;
    unique(): PgColumn<T>;
    default(val: any): PgColumn<T>;
    defaultRandom(): PgColumn<T>;
    defaultNow(): PgColumn<T>;
    primaryKey(): PgColumn<T>;
    references(ref: () => PgColumn<any>, actions?: { onDelete?: string; onUpdate?: string }): PgColumn<T>;
  }

  export type PgColumnBuilder = PgColumn;

  export function pgTable<TName extends string, TColumns extends Record<string, any>>(
    name: TName,
    columns: TColumns
  ): TColumns & { _name: TName };

  export function uuid(name: string): PgColumn<string>;
  export function varchar(name: string, config?: { length?: number }): PgColumn<string>;
  export function integer(name: string): PgColumn<number>;
  export function real(name: string): PgColumn<number>;
  export function boolean(name: string): PgColumn<boolean>;
  export function timestamp(name: string, config?: { withTimezone?: boolean }): PgColumn<Date>;
  export function date(name: string): PgColumn<string>;
  export function time(name: string): PgColumn<string>;

  export function customType<TConfig extends { data: any; driverData?: any }>(config: {
    dataType(): string;
    toDriver?(val: TConfig["data"]): any;
    fromDriver?(val: any): TConfig["data"];
  }): (name: string) => PgColumn<TConfig["data"]>;
}

