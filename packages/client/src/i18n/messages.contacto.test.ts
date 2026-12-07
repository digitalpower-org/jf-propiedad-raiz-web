import { describe, expect, it } from 'vitest';
import en from '../../messages/en.json';
import es from '../../messages/es.json';

describe.each([
  ['es', es],
  ['en', en],
])('correos de contacto (%s)', (_idioma, mensajes) => {
  it('el pie muestra el correo real', () => {
    expect(mensajes.footer.contactEmailPlaceholder).toBe('info@jfpropiedadraiz.com');
  });

  it('no nombra buzones del dominio que no existen', () => {
    const correos = JSON.stringify(mensajes).match(/[\w.-]+@jfpropiedadraiz\.com/g) ?? [];
    expect([...new Set(correos)]).toEqual(['info@jfpropiedadraiz.com']);
  });
});
