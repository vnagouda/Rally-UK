export class InvalidPenceError extends Error {
  constructor(message = "Pence must be an integer") {
    super(message);
    this.name = "InvalidPenceError";
  }
}

export class NegativeMoneyError extends Error {
  constructor(message = "Money amount cannot be negative") {
    super(message);
    this.name = "NegativeMoneyError";
  }
}
