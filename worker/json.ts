/** The request's JSON, or undefined when it isn't JSON, which the parsers refuse. */
export const readJson = (request: { json(): Promise<unknown> }) =>
  request.json().catch(() => undefined);
