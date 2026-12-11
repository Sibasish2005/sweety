export class HttpError extends Error {
  constructor(status, message, field, extra) {
    super(message);
    this.status = status;
    this.field = field;
    this.extra = extra;
  }
}
