/** Application-level failures shared by every module. Mapped to Problem Details by the HTTP adapter. */
export class NotFoundError extends Error {
  constructor(
    readonly resource: string,
    readonly identifier: string,
  ) {
    super(`${resource} "${identifier}" não encontrado.`);
    this.name = 'NotFoundError';
  }
}
