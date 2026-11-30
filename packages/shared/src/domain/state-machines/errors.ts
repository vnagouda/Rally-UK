export class InvalidStateTransitionError extends Error {
  readonly entity: string;
  readonly from: string;
  readonly to: string;

  constructor(entity: string, from: string, to: string) {
    super(`Invalid ${entity} transition from '${from}' to '${to}'`);
    this.name = "InvalidStateTransitionError";
    this.entity = entity;
    this.from = from;
    this.to = to;
  }
}
