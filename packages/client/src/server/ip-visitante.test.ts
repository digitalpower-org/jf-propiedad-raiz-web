import { describe, expect, it } from 'vitest';
import { ipDelVisitante } from './ip-visitante';

const VISITANTE = '191.95.34.20';
const GOOGLE = '35.219.200.5, 192.178.13.9';

describe('ipDelVisitante (App Hosting agrega dos saltos de Google)', () => {
  it('toma el tercer valor desde el final, como llega en producción', () => {
    const headers = new Headers({ 'x-forwarded-for': `${VISITANTE}, ${GOOGLE}` });
    expect(ipDelVisitante(headers)).toBe(VISITANTE);
  });

  it('lo que mande el cliente queda a la izquierda y no cambia la IP', () => {
    const headers = new Headers({ 'x-forwarded-for': `1.2.3.4, 5.6.7.8, ${VISITANTE}, ${GOOGLE}` });
    expect(ipDelVisitante(headers)).toBe(VISITANTE);
  });

  it('control: nunca devuelve un salto de Google (el error que compartía el límite)', () => {
    const headers = new Headers({ 'x-forwarded-for': `${VISITANTE}, ${GOOGLE}` });
    expect(ipDelVisitante(headers)).not.toBe('35.219.200.5');
  });

  it('con uno o dos valores (local, pruebas) usa el primero', () => {
    expect(ipDelVisitante(new Headers({ 'x-forwarded-for': VISITANTE }))).toBe(VISITANTE);
    expect(ipDelVisitante(new Headers({ 'x-forwarded-for': `${VISITANTE}, 10.0.0.1` }))).toBe(
      VISITANTE,
    );
  });

  it('sin x-forwarded-for usa x-real-ip, y sin ninguna devuelve undefined', () => {
    expect(ipDelVisitante(new Headers({ 'x-real-ip': ' 198.51.100.4 ' }))).toBe('198.51.100.4');
    expect(ipDelVisitante(new Headers({ 'x-client-ip': '9.9.9.9' }))).toBeUndefined();
  });
});
