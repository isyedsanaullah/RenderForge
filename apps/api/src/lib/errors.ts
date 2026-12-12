export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function getPgErrorCode(err: unknown): string | undefined {
  if (!err || typeof err !== 'object') return undefined;
  if ('code' in err && typeof err.code === 'string') return err.code;
  if (
    'cause' in err &&
    err.cause &&
    typeof err.cause === 'object' &&
    'code' in err.cause &&
    typeof err.cause.code === 'string'
  ) {
    return err.cause.code;
  }
  return undefined;
}
