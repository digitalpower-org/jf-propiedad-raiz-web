const normalizar = (ruta: string) => ruta.split(/[?#]/)[0]!.replace(/\/+$/, '');

/**
 * ¿El enlace de navegación `href` corresponde a la página actual?
 * La portada (`/es`, `/en`) solo con coincidencia exacta; las demás secciones también en sus
 * subrutas (`/es/servicios/asesoria-legal` activa «Servicios»), sin confundir prefijos parecidos.
 */
export function esEnlaceActivo(pathname: string | null | undefined, href: string): boolean {
  if (!pathname) return false;
  const actual = normalizar(pathname);
  const destino = normalizar(href);
  if (actual === destino) return true;
  const esPortada = destino.split('/').filter(Boolean).length <= 1;
  return !esPortada && actual.startsWith(`${destino}/`);
}
