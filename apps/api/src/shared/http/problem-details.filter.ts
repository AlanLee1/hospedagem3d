import { Catch, HttpException, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthenticationError, ForbiddenError } from '../application/errors.js';
import type { JsonLogger } from './json-logger.js';
import { negotiateLanguage } from './language.js';
import { requestContext } from './request-context.js';
import { httpStatusProblem, problemInstance, toProblem, type Problem } from './problem-details.js';

/** Every error leaves the API as application/problem+json (RFC 9457), in the requested language. */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  constructor(private readonly logger: JsonLogger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const language = negotiateLanguage(req.header('accept-language'));
    const base = exception instanceof HttpException ? httpStatusProblem(exception.getStatus(), language) : toProblem(exception, language);
    const problem: Problem = { ...base, instance: problemInstance(req.originalUrl), traceId: requestContext.current()?.traceId };
    if (exception instanceof AuthenticationError) this.logger.write('warn', 'panel authentication failed', { reason: exception.reason, status: 401 });
    if (exception instanceof ForbiddenError) this.logger.write('warn', 'panel role not allowed', { role: exception.role, status: 403 });
    if (problem.status >= 500) {
      const err = exception instanceof Error ? exception : new Error(String(exception));
      this.logger.write(problem.status === 500 ? 'error' : 'warn', err.message, { problemType: problem.type, status: problem.status, ...(problem.status === 500 ? { stack: err.stack } : {}) });
    }
    if (problem.status === 401) res.setHeader('WWW-Authenticate', 'Bearer');
    res.setHeader('Content-Language', language);
    res.vary('Accept-Language');
    res.status(problem.status).type('application/problem+json').send(JSON.stringify(problem));
  }
}
