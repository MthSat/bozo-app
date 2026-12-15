export class StorageError extends Error {
  constructor(code, message, cause) {
    super(message ?? code);
    this.name = 'StorageError';
    this.code = code;
    if (cause) this.cause = cause;
  }
}
