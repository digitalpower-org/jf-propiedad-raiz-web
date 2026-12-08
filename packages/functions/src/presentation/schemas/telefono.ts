/** E.164: `+` y entre 7 y 15 dígitos, sin cero inicial. */
export const TELEFONO_E164 = /^\+[1-9]\d{6,14}$/;

/**
 * Normaliza solo lo que indica AC3.1.3: 10 dígitos que empiezan por 3 se
 * asumen Colombia (`+57`). Respeta un E.164 ya válido y un `57` + 10 dígitos
 * (con o sin formato). Cualquier otro valor se deja igual y lo rechaza el regex.
 */
export function normalizarTelefono(valor: string): string {
  const limpio = valor.trim();
  if (TELEFONO_E164.test(limpio)) return limpio;
  const digitos = limpio.replace(/\D/g, '');
  if (/^3\d{9}$/.test(digitos)) return `+57${digitos}`;
  if (/^57\d{10}$/.test(digitos)) return `+${digitos}`;
  return limpio;
}
