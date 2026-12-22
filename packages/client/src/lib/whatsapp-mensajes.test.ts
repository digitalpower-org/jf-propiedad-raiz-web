import { describe, expect, it } from 'vitest';

import {
  NOTA_VISITANTE_EN_INGLES,
  conNotaDeIdioma,
  mensajeWhatsAppCotizarServicio,
  mensajeWhatsAppGeneral,
  mensajeWhatsAppInmueble,
  mensajeWhatsAppServicios,
} from './whatsapp-mensajes';

describe('mensajes de WhatsApp | siempre en español', () => {
  it('en español no añade la nota de idioma', () => {
    expect(conNotaDeIdioma('Hola', 'es')).toBe('Hola');
  });

  it('en inglés añade la nota al final, separada por una línea en blanco', () => {
    expect(conNotaDeIdioma('Hola', 'en')).toBe(`Hola\n\n${NOTA_VISITANTE_EN_INGLES}`);
  });

  it('el mensaje general y el de servicios están en español en ambos idiomas', () => {
    for (const idioma of ['es', 'en'] as const) {
      expect(mensajeWhatsAppGeneral(idioma)).toMatch(/^Hola, me interesa un inmueble\./);
      expect(mensajeWhatsAppServicios(idioma)).toMatch(/^Hola, me gustaría más información/);
    }
  });

  it('el de un inmueble lleva el código y el título en español', () => {
    const mensaje = mensajeWhatsAppInmueble(
      { codigo: 'JF-0012', tituloEs: 'Casa en Llanogrande' },
      'en',
    );
    expect(mensaje).toMatch(/^Hola, me interesa el inmueble JF-0012 - Casa en Llanogrande\./);
    expect(mensaje.endsWith(NOTA_VISITANTE_EN_INGLES)).toBe(true);
  });

  it('sin título, el de un inmueble queda solo con el código', () => {
    expect(mensajeWhatsAppInmueble({ codigo: 'JF-0012', tituloEs: ' ' }, 'es')).toBe(
      'Hola, me interesa el inmueble JF-0012. ¿Podrían darme más información?',
    );
  });

  it('el de cotizar un servicio lleva su título', () => {
    expect(mensajeWhatsAppCotizarServicio('Topografía', 'es')).toBe(
      'Hola, quiero cotizar el servicio Topografía.',
    );
  });
});
