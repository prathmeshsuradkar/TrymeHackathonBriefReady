export class AppError extends Error {
  constructor(
    public readonly errorCode: string,
    message: string,
    public readonly statusCode: number = 400,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = "AppError";
  }
}

export function toErrorResponse(err: unknown) {
  if (err instanceof AppError) {
    return {
      status: err.statusCode,
      body: {
        error_code: err.errorCode,
        message: err.message,
        details: err.details,
      },
    };
  }

  return {
    status: 500,
    body: {
      error_code: "INTERNAL_ERROR",
      message: "An unexpected server error occurred.",
    },
  };
}

