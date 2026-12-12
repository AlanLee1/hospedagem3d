import type { Language } from '../kernel/index.js';

/** Problem Details titles and details in the guest languages (C3: Accept-Language drives the texts). */
export interface ProblemMessages {
  readonly validationTitle: string;
  readonly validationSummary: (count: number) => string;
  readonly unreadableBody: string;
  readonly unknownScenario: string;
  readonly notFoundTitle: string;
  /** `identifier` is only given when it is safe to echo (a well-formed slug). */
  readonly notFoundDetail: (resource: string, identifier?: string) => string;
  readonly payloadTooLargeTitle: string;
  readonly unsupportedMediaTitle: string;
  readonly requestErrorTitle: string;
  readonly selectionUnavailable: { readonly title: string; readonly detail: string };
  readonly engineTimeout: { readonly title: string; readonly detail: string };
  readonly engineInvalid: { readonly title: string; readonly detail: string };
  readonly engineUnavailable: { readonly title: string; readonly detail: string };
  readonly unauthorized: { readonly title: string; readonly detail: string };
  readonly forbidden: { readonly title: string; readonly detail: string };
  readonly conflictTitle: string;
  readonly serviceUnavailable: { readonly title: string; readonly detail: string };
  readonly internal: { readonly title: string; readonly detail: string };
}

/** Resources named in `notFoundDetail`; the others read the same in the three languages. */
const RESOURCES: Record<string, Partial<Record<Language, string>>> = { Room: { 'pt-BR': 'Quarto', es: 'Habitación' } };
const named = (resource: string, language: Language) => RESOURCES[resource]?.[language] ?? resource;

const quoted = (identifier?: string) => (identifier === undefined ? '' : ` "${identifier}"`);

export const PROBLEM_MESSAGES: Record<Language, ProblemMessages> = {
  'pt-BR': {
    validationTitle: 'Requisição inválida',
    validationSummary: (n) => (n === 1 ? 'A requisição tem 1 erro.' : `A requisição tem ${n} erros.`),
    unreadableBody: 'Corpo da requisição ilegível (JSON inválido?).',
    unknownScenario: 'Cenário do motor fake desconhecido.',
    notFoundTitle: 'Recurso não encontrado',
    notFoundDetail: (resource, id) => `${named(resource, 'pt-BR')}${quoted(id)} não encontrado.`,
    payloadTooLargeTitle: 'Corpo da requisição grande demais',
    unsupportedMediaTitle: 'Formato de conteúdo não suportado',
    requestErrorTitle: 'Erro na requisição',
    selectionUnavailable: { title: 'Seleção indisponível', detail: 'Essa opção não está mais disponível para as datas escolhidas. Escolha outra e tente novamente.' },
    engineTimeout: { title: 'Motor de reservas sem resposta', detail: 'O motor de reservas demorou demais. Tente novamente em instantes.' },
    engineInvalid: { title: 'Resposta inválida do motor de reservas', detail: 'Não foi possível confirmar preços agora. Tente novamente em instantes.' },
    engineUnavailable: { title: 'Motor de reservas indisponível', detail: 'Não foi possível consultar preços agora. Tente novamente em instantes.' },
    unauthorized: { title: 'Não autenticado', detail: 'Entre novamente para continuar.' },
    forbidden: { title: 'Sem permissão', detail: 'Seu papel não permite esta operação.' },
    conflictTitle: 'Conflito com o estado atual',
    serviceUnavailable: { title: 'Serviço indisponível', detail: 'O serviço está temporariamente indisponível. Tente novamente em instantes.' },
    internal: { title: 'Erro inesperado', detail: 'Ocorreu um erro inesperado.' },
  },
  es: {
    validationTitle: 'Solicitud no válida',
    validationSummary: (n) => (n === 1 ? 'La solicitud tiene 1 error.' : `La solicitud tiene ${n} errores.`),
    unreadableBody: 'No se pudo leer el cuerpo de la solicitud (¿JSON no válido?).',
    unknownScenario: 'Escenario del motor simulado desconocido.',
    notFoundTitle: 'Recurso no encontrado',
    notFoundDetail: (resource, id) => `${named(resource, 'es')}${quoted(id)} no encontrad${resource === 'Room' ? 'a' : 'o'}.`,
    payloadTooLargeTitle: 'El cuerpo de la solicitud es demasiado grande',
    unsupportedMediaTitle: 'Formato de contenido no admitido',
    requestErrorTitle: 'Error en la solicitud',
    selectionUnavailable: { title: 'Selección no disponible', detail: 'Esta opción ya no está disponible para las fechas elegidas. Elija otra e inténtelo de nuevo.' },
    engineTimeout: { title: 'El motor de reservas no responde', detail: 'El motor de reservas tardó demasiado. Inténtelo de nuevo en unos instantes.' },
    engineInvalid: { title: 'Respuesta no válida del motor de reservas', detail: 'No fue posible confirmar los precios. Inténtelo de nuevo en unos instantes.' },
    engineUnavailable: { title: 'Motor de reservas no disponible', detail: 'No fue posible consultar los precios. Inténtelo de nuevo en unos instantes.' },
    unauthorized: { title: 'No autenticado', detail: 'Inicie sesión de nuevo para continuar.' },
    forbidden: { title: 'Sin permiso', detail: 'Su rol no permite esta operación.' },
    conflictTitle: 'Conflicto con el estado actual',
    serviceUnavailable: { title: 'Servicio no disponible', detail: 'El servicio no está disponible temporalmente. Inténtelo de nuevo en unos instantes.' },
    internal: { title: 'Error inesperado', detail: 'Se produjo un error inesperado.' },
  },
  en: {
    validationTitle: 'Invalid request',
    validationSummary: (n) => (n === 1 ? 'The request has 1 error.' : `The request has ${n} errors.`),
    unreadableBody: 'The request body could not be read (invalid JSON?).',
    unknownScenario: 'Unknown fake engine scenario.',
    notFoundTitle: 'Resource not found',
    notFoundDetail: (resource, id) => `${resource}${quoted(id)} not found.`,
    payloadTooLargeTitle: 'Request body too large',
    unsupportedMediaTitle: 'Unsupported content type',
    requestErrorTitle: 'Request error',
    selectionUnavailable: { title: 'Selection unavailable', detail: 'This option is no longer available for the chosen dates. Pick another and try again.' },
    engineTimeout: { title: 'Booking engine did not respond', detail: 'The booking engine took too long. Please try again shortly.' },
    engineInvalid: { title: 'Invalid booking engine response', detail: 'Prices could not be confirmed right now. Please try again shortly.' },
    engineUnavailable: { title: 'Booking engine unavailable', detail: 'Prices could not be checked right now. Please try again shortly.' },
    unauthorized: { title: 'Not authenticated', detail: 'Sign in again to continue.' },
    forbidden: { title: 'Not allowed', detail: 'Your role does not allow this operation.' },
    conflictTitle: 'Conflict with the current state',
    serviceUnavailable: { title: 'Service unavailable', detail: 'The service is temporarily unavailable. Please try again shortly.' },
    internal: { title: 'Unexpected error', detail: 'An unexpected error occurred.' },
  },
};
