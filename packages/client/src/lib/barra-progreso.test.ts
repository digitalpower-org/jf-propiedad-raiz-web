import { afterEach, describe, expect, it, vi } from 'vitest';
import { barraProgreso } from './barra-progreso';

afterEach(() => barraProgreso.reset());

describe('barraProgreso (AC2.2.4)', () => {
  it('avisa al empezar y al terminar la última carga', () => {
    const oyente = vi.fn();
    const quitar = barraProgreso.suscribir(oyente);

    barraProgreso.start();
    barraProgreso.start();
    barraProgreso.complete();
    expect(barraProgreso.activa()).toBe(true);
    barraProgreso.complete();
    expect(barraProgreso.activa()).toBe(false);
    expect(oyente.mock.calls.map(([activa]) => activa)).toEqual([true, true, true, false]);
    quitar();
  });

  it('un complete de más no deja el contador en negativo', () => {
    barraProgreso.complete();
    barraProgreso.start();
    expect(barraProgreso.activa()).toBe(true);
  });

  it('reset la apaga aunque queden cargas', () => {
    barraProgreso.start();
    barraProgreso.start();
    barraProgreso.reset();
    expect(barraProgreso.activa()).toBe(false);
  });
});
