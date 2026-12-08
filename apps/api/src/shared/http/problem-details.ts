import { BookingEngineError } from '../booking-engine/booking-engine.gateway.js';
import { NotFoundError } from '../application/errors.js';
import { DomainValidationError } from '../kernel/index.js';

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

export class HttpProblem extends Error {
  constructor(readonly problem: Omit<Problem, 'instance' | 'traceId'>) {
    super(problem.detail ?? problem.title);
  }
}

const urn = (code: string) => `urn:resort3d:problem:${code}`;

/** Maps known errors to Problem Details. Unknown errors become a 500 without internals. */
export function toProblem(error: unknown): Omit<Problem, 'instance' | 'traceId'> {
  if (error instanceof HttpProblem) return error.problem;
  if (error instanceof DomainValidationError) {
    return {
      type: urn('validation'),
      title: 'Requisição inválida',
      status: 400,
      detail: error.issues.length === 1 ? error.issues[0]!.message : `A requisição tem ${error.issues.length} erros.`,
      errors: error.issues.map((i) => ({ pointer: i.pointer ?? '', code: i.code, message: i.message })),
    };
  }
  if (error instanceof NotFoundError) {
    return { type: urn('not-found'), title: 'Recurso não encontrado', status: 404, detail: error.message };
  }
  if (error instanceof BookingEngineError) {
    switch (error.failure) {
      case 'timeout':
        return { type: urn('booking-engine-timeout'), title: 'Motor de reservas sem resposta', status: 504, detail: 'O motor de reservas demorou demais. Tente novamente em instantes.' };
      case 'invalid-response':
        return { type: urn('booking-engine-invalid-response'), title: 'Resposta inválida do motor de reservas', status: 502, detail: 'Não foi possível confirmar preços agora. Tente novamente em instantes.' };
      default:
        return { type: urn('booking-engine-unavailable'), title: 'Motor de reservas indisponível', status: 503, detail: 'Não foi possível consultar preços agora. Tente novamente em instantes.' };
    }
  }
  return { type: urn('internal'), title: 'Erro inesperado', status: 500, detail: 'Ocorreu um erro inesperado.' };
}
