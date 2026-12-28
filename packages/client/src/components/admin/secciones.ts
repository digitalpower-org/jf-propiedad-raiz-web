/**
 * Secciones del panel (US4.1, solo en español). `disponible: false` se muestra como
 * «Próximamente» hasta que la sección exista.
 */
export interface SeccionAdmin {
  readonly clave: 'inicio' | 'inmuebles' | 'servicios' | 'nosotros' | 'aliados' | 'legales';
  readonly etiqueta: string;
  /** Ruta relativa a `/{locale}/admin`. */
  readonly ruta: string;
  readonly disponible: boolean;
  readonly descripcion: string;
}

export const SECCIONES_ADMIN: readonly SeccionAdmin[] = [
  {
    clave: 'inicio',
    etiqueta: 'Inicio',
    ruta: '',
    disponible: true,
    descripcion: 'Resumen del panel.',
  },
  {
    clave: 'inmuebles',
    etiqueta: 'Inmuebles',
    ruta: '/propiedades',
    disponible: true,
    descripcion: 'Ver, ocultar y activar los inmuebles publicados.',
  },
  {
    clave: 'servicios',
    etiqueta: 'Servicios',
    ruta: '/servicios',
    disponible: true,
    descripcion: 'Crear, editar, ordenar, ocultar y activar los servicios de la empresa.',
  },
  {
    clave: 'nosotros',
    etiqueta: 'Nosotros',
    ruta: '/nosotros',
    disponible: true,
    descripcion: 'Actualizar el texto y el equipo de la página Nosotros.',
  },
  {
    clave: 'aliados',
    etiqueta: 'Empresas aliadas',
    ruta: '/aliados',
    disponible: true,
    descripcion: 'Agregar, ordenar o quitar los logos de empresas aliadas de la portada.',
  },
  {
    clave: 'legales',
    etiqueta: 'Textos legales',
    ruta: '/legales',
    disponible: true,
    descripcion: 'Editar los términos, el aviso de privacidad y la política de datos.',
  },
];

export function rutaAdmin(locale: string, seccion: SeccionAdmin): string {
  return `/${locale}/admin${seccion.ruta}`;
}
