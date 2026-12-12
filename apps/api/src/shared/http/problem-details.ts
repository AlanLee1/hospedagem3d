import { BookingEngineError } from '../booking-engine/booking-engine.gateway.js';
import { AuthenticationError, ConflictError, DependencyUnavailableError, ForbiddenError, NotFoundError, SelectionConflictError } from '../application/errors.js';
import { DEFAULT_LANGUAGE, DomainValidationError, isSlug, type Language } from '../kernel/index.js';
import { PROBLEM_MESSAGES } from './problem-messages.js';

/** RFC 9457 body. `type` uses the URN namespace urn:resort3d:problem:<code>. */
export interface Problem {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
  traceId?: string;
  errors?: Array<{ pointer: string; code: string; message: string }>;
}

export type ProblemBody = Omit<Problem, 'instance' | 'traceId'>;

export const urn = (code: string) => `urn:resort3d:problem:${code}`;

const MAX_INSTANCE_LENGTH = 200;

/** Request path for `instance`: no query string and a bounded length. */
export const problemInstance = (url: string): string => url.split('?')[0]!.slice(0, MAX_INSTANCE_LENGTH);

/**
 * Maps known errors to Problem Details in the requested language. Unknown errors become a 500
 * without internals. `errors[].message` stays in pt-BR (diagnostic): clients key on `code`.
 */
export function toProblem(error: unknown, language: Language = DEFAULT_LANGUAGE): ProblemBody {
  const text = PROBLEM_MESSAGES[language];
  if (error instanceof DomainValidationError) {
    const single = error.issues.length === 1 && language === DEFAULT_LANGUAGE;
    return {
      type: urn('validation'),
      title: text.validationTitle,
      status: 400,
      detail: single ? error.issues[0]!.message : text.validationSummary(error.issues.length),
      errors: error.issues.map((i) => ({ pointer: i.pointer ?? '', code: i.code, message: i.message })),
    };
  }
  if (error instanceof NotFoundError) {
    // Never echo free text typed into the URL (F1-BE-D02): only well-formed slugs.
    const identifier = isSlug(error.identifier) ? error.identifier : undefined;
    return { type: urn('not-found'), title: text.notFoundTitle, status: 404, detail: text.notFoundDetail(error.resource, identifier) };
  }
  if (error instanceof AuthenticationError) {
    return { type: urn('unauthorized'), status: 401, ...text.unauthorized };
  }
  if (error instanceof ForbiddenError) {
    return { type: urn('forbidden'), status: 403, ...text.forbidden };
  }
  if (error instanceof ConflictError) {
    return {
      type: urn(error.code),
      title: text.conflictTitle,
      status: 409,
      detail: error.message,
      ...(error.issues.length > 0 ? { errors: error.issues.map((i) => ({ ...i })) } : {}),
    };
  }
  if (error instanceof SelectionConflictError) {
    return {
      type: urn('selection-unavailable'),
      status: 409,
      ...text.selectionUnavailable,
      errors: [{ pointer: error.pointer, code: error.code, message: error.message }],
    };
  }
  if (error instanceof BookingEngineError) {
    switch (error.failure) {
      case 'timeout':
        return { type: urn('booking-engine-timeout'), status: 504, ...text.engineTimeout };
      case 'invalid-response':
        return { type: urn('booking-engine-invalid-response'), status: 502, ...text.engineInvalid };
      default:
        return { type: urn('booking-engine-unavailable'), status: 503, ...text.engineUnavailable };
    }
  }
  if (error instanceof DependencyUnavailableError) {
    return { type: urn('service-unavailable'), status: 503, ...text.serviceUnavailable };
  }
  return { type: urn('internal'), status: 500, ...text.internal };
}

/** Errors raised by the HTTP layer itself (unknown route, unreadable or oversized body…). */
export function httpStatusProblem(status: number, language: Language = DEFAULT_LANGUAGE): ProblemBody {
  const text = PROBLEM_MESSAGES[language];
  if (status === 404) return { type: urn('not-found'), title: text.notFoundTitle, status };
  if (status === 400) return { type: urn('validation'), title: text.validationTitle, status, detail: text.unreadableBody };
  const title = status === 413 ? text.payloadTooLargeTitle : status === 415 ? text.unsupportedMediaTitle : text.requestErrorTitle;
  return { type: urn(`http-${status}`), title, status };
}
