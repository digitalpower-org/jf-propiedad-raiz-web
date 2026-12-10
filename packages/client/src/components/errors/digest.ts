/**
 * Identificador del error para cruzarlo con los registros del servidor. El valor lanzado puede no
 * ser un `Error` (errores de componentes cliente), así que se revisa antes de leerlo.
 */
export function digestDe(error: unknown): string | undefined {
  if (!(error instanceof Error) || !('digest' in error)) return undefined;
  return typeof error.digest === 'string' && error.digest !== '' ? error.digest : undefined;
}
