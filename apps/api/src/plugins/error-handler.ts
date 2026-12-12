import type { FastifyError, FastifyInstance } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import { AppError } from '../lib/errors.js';

export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((err: FastifyError | Error, req, reply) => {
    if (err instanceof AppError) {
      return reply.code(err.statusCode).send({
        error: {
          code: err.code,
          message: err.message,
        },
      });
    }

    if (
      hasZodFastifySchemaValidationErrors(err) ||
      ('validation' in err && Boolean(err.validation))
    ) {
      return reply.code(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: err.message || 'Validation failed',
        },
      });
    }

    const fastifyCode = 'code' in err ? err.code : undefined;
    const statusCode = 'statusCode' in err && typeof err.statusCode === 'number' ? err.statusCode : 500;

    if (fastifyCode === 'FST_REQ_FILE_TOO_LARGE' || statusCode === 413) {
      return reply.code(413).send({
        error: {
          code: 'PAYLOAD_TOO_LARGE',
          message: 'Uploaded file exceeds the 1 MB limit',
        },
      });
    }

    if (statusCode === 429) {
      return reply.code(429).send({
        error: {
          code: 'RATE_LIMITED',
          message: err.message || 'Too many requests',
        },
      });
    }

    if (statusCode >= 400 && statusCode < 500) {
      return reply.code(statusCode).send({
        error: {
          code: typeof fastifyCode === 'string' ? fastifyCode : 'BAD_REQUEST',
          message: err.message || 'Bad request',
        },
      });
    }

    req.log.error({ err }, 'Unhandled internal error');
    return reply.code(500).send({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Internal server error',
      },
    });
  });
}
