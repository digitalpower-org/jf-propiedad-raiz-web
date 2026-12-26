import { describe, expect, it } from 'vitest';
import { paginaSuperior } from './pagina-superior';

describe('paginaSuperior (AC2.1.10)', () => {
  it.each([
    ['/es/venta', 'home'],
    ['/en/rent', 'home'],
    ['/es/proyectos', 'home'],
    ['/es/servicios', 'home'],
    ['/es/contacto', 'home'],
    ['/es/servicios/asesoria-legal', 'services'],
    ['/en/services/asesoria-legal', 'services'],
  ])('%s → %s', (ruta, superior) => {
    expect(paginaSuperior(ruta)).toBe(superior);
  });

  it.each(['/es', '/en', '/es/propiedad/casa-JF-0001', '/es/no-existe', '/es/admin'])(
    '%s no tiene chevron propio',
    (ruta) => {
      expect(paginaSuperior(ruta)).toBeNull();
    },
  );
});
