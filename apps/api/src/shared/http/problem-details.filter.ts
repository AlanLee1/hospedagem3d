import { Catch, HttpException, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { JsonLogger } from './json-logger.js';
import { requestContext } from './request-context.js';
import { toProblem, type Problem } from './problem-details.js';

/** Every error leaves the API as application/problem+json (RFC 9457). */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  constructor(private readonly logger: JsonLogger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const base = exception instanceof HttpException ? fromHttpException(exception) : toProblem(exception);
    const problem: Problem = { ...base, instance: req.originalUrl.split('?')[0], traceId: requestContext.current()?.traceId };
    if (problem.status >= 500) {
      const err = exception instanceof Error ? exception : new Error(String(exception));
      this.logger.write(problem.status === 500 ? 'error' : 'warn', err.message, { problemType: problem.type, status: problem.status, ...(problem.status === 500 ? { stack: err.stack } : {}) });
    }
    res.status(problem.status).type('application/problem+json').send(JSON.stringify(problem));
  }
}

function fromHttpException(e: HttpException): Omit<Problem, 'instance' | 'traceId'> {
  const status = e.getStatus();
  if (status === 404) return { type: 'urn:resort3d:problem:not-found', title: 'Recurso não encontrado', status };
  if (status === 400) return { type: 'urn:resort3d:problem:validation', title: 'Requisição inválida', status, detail: 'Corpo da requisição ilegível (JSON inválido?).' };
  return { type: `urn:resort3d:problem:http-${status}`, title: e.message, status };
}
