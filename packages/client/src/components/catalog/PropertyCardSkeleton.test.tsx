import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { renderSkeletons } from './property-grid-hooks';
import huesoStyles from './Hueso.module.css';
import cardStyles from './PropertyCard.module.css';

// AC2.2.8: la carga inicial es una grilla de `Hueso` (bloques de carga propios, sin Mantine) con las proporciones de la
// tarjeta real (imagen 4:3 y líneas de texto), sin spinners.
beforeAll(() => {
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
});

const whatsapp = vi.hoisted(() => ({ numero: null as string | null }));
vi.mock('@/lib/whatsapp', () => ({ getWhatsAppNumber: () => whatsapp.numero }));

afterEach(() => {
  cleanup();
  whatsapp.numero = null;
});

const renderGrilla = (cantidad?: number) => render(<>{renderSkeletons(cantidad)}</>);

describe('renderSkeletons (AC2.2.8)', () => {
  it('pinta una tarjeta de carga por cada elemento pedido', () => {
    renderGrilla(4);
    expect(screen.getAllByTestId('skeleton-card')).toHaveLength(4);
  });

  it('por defecto pinta una página completa (12)', () => {
    renderGrilla();
    expect(screen.getAllByTestId('skeleton-card')).toHaveLength(12);
  });

  it('cada tarjeta usa las clases de la real: contenedor de imagen 4:3 y bloque de texto', () => {
    renderGrilla(1);
    const tarjeta = screen.getByTestId('skeleton-card');
    expect(tarjeta).toHaveClass(cardStyles.card!);
    const imagen = screen.getByTestId('skeleton-imagen');
    expect(imagen.parentElement).toHaveClass(cardStyles.imageContainer!);
    expect(tarjeta.querySelector(`.${cardStyles.content}`)).not.toBeNull();
    expect(tarjeta.querySelector(`.${cardStyles.actions}`)).not.toBeNull();
  });

  it('sin número de WhatsApp: bloque de carga en la imagen y en cada línea de texto', () => {
    renderGrilla(1);
    const tarjeta = screen.getByTestId('skeleton-card');
    // Imagen + código y operación + 2 de título + ubicación + 4 especificaciones + precio + botón.
    expect(tarjeta.querySelectorAll(`.${huesoStyles.hueso}`)).toHaveLength(12);
  });

  it('con número de WhatsApp reserva también el segundo botón, como la tarjeta real', () => {
    whatsapp.numero = '573001234567';
    renderGrilla(1);
    const acciones = screen
      .getByTestId('skeleton-card')
      .querySelector(`.${cardStyles.actions}`) as HTMLElement;
    expect(acciones.querySelectorAll(`.${huesoStyles.hueso}`)).toHaveLength(2);
    expect(acciones.querySelector(`.${cardStyles.whatsappLink}`)).not.toBeNull();
  });

  it('la grilla queda ocupada para lectores de pantalla y las tarjetas ocultas, sin spinner', () => {
    renderGrilla(2);
    const grilla = screen.getByTestId('skeleton-grid');
    expect(grilla).toHaveAttribute('aria-busy', 'true');
    for (const tarjeta of within(grilla).getAllByTestId('skeleton-card')) {
      expect(tarjeta).toHaveAttribute('aria-hidden', 'true');
    }
    expect(grilla.querySelector('.mantine-Loader-root')).toBeNull();
  });
});
