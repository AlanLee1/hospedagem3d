import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { parseFakeScenario } from '../booking-engine/fake/fake-scenario.js';
import type { JsonLogger } from './json-logger.js';
import { HttpProblem, toProblem } from './problem-details.js';
import { requestContext, type RequestContext } from './request-context.js';

const TRACEPARENT = /^[\da-f]{2}-([\da-f]{32})-[\da-f]{16}-[\da-f]{2}$/;
const SAFE_ID = /^[A-Za-z0-9._-]{1,64}$/;

function traceIdFrom(req: Request): string {
  const traceparent = req.header('traceparent');
  const match = traceparent ? TRACEPARENT.exec(traceparent) : null;
  if (match) return match[1]!;
  const requestId = req.header('x-request-id');
  if (requestId && SAFE_ID.test(requestId)) return requestId;
  return randomUUID().replace(/-/g, '');
}

/**
 * Express middleware: opens the request context (traceId, optional fake scenario),
 * echoes X-Request-Id and writes one access-log line per request (no bodies, no query strings).
 */
export function requestContextMiddleware(logger: JsonLogger, options: { fakeScenariosEnabled: boolean }) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const started = process.hrtime.bigint();
    const traceId = traceIdFrom(req);
    res.setHeader('X-Request-Id', traceId);
    const ctx: RequestContext = { traceId };
    requestContext.run(ctx, () => {
      const header = req.header('x-fake-engine-scenario');
      if (header !== undefined && options.fakeScenariosEnabled) {
        const scenario = parseFakeScenario(header);
        if (!scenario) {
          const problem = toProblem(new HttpProblem({ type: 'urn:resort3d:problem:validation', title: 'Requisição inválida', status: 400, detail: `Cenário do motor fake desconhecido: "${header}".` }));
          res.status(400).type('application/problem+json').send(JSON.stringify({ ...problem, instance: req.path, traceId }));
          return;
        }
        ctx.fakeScenario = scenario;
      }
      res.on('finish', () => {
        const durationMs = Number(process.hrtime.bigint() - started) / 1e6;
        // 'finish' may fire outside the async context: pass the captured context explicitly.
        logger.write(res.statusCode >= 500 ? 'error' : 'info', 'request completed', {
          traceId: ctx.traceId,
          ...(ctx.tenantId ? { tenantId: ctx.tenantId } : {}),
          method: req.method,
          path: req.path,
          status: res.statusCode,
          durationMs: Math.round(durationMs * 10) / 10,
          ...(ctx.fakeScenario ? { fakeScenario: ctx.fakeScenario } : {}),
        });
      });
      next();
    });
  };
}
