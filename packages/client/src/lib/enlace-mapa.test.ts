import { describe, expect, it } from 'vitest';

import { esEnlaceGoogleMaps } from './enlace-mapa';

describe('esEnlaceGoogleMaps en el panel (AC1.7.13, AC4.1.12)', () => {
  it.each([
    'https://maps.app.goo.gl/AbCdEf123456',
    'https://maps.app.goo.gl/AbCdEf123456?g_st=ic',
    'https://goo.gl/maps/AbCdEf123456',
    'https://www.google.com/maps/place/Rionegro/@6.15,-75.37,15z',
    'https://google.com/maps?q=6.15,-75.37',
    'https://www.google.com.co/maps/@6.15,-75.37,15z',
    'https://maps.google.com/?q=6.15,-75.37',
  ])('admite %s', (url) => {
    expect(esEnlaceGoogleMaps(url)).toBe(true);
  });

  it.each([
    '',
    'Carrera 50 # 10-20',
    'maps.app.goo.gl/AbCdEf123456',
    'http://maps.app.goo.gl/AbCdEf123456',
    'https://maps.app.goo.gl/',
    'https://goo.gl/AbCdEf123456',
    'https://www.google.com/search?q=rionegro',
    'https://www.google.com/mapsfalso',
    'https://www.google.com/maps/embed?pb=1',
    'https://maps.google.com.ejemplo.com/?q=1',
    'https://ejemplo.com/https://maps.google.com/',
    'https://www.google.com@ejemplo.com/maps',
    'https://usuario@www.google.com/maps/place/x',
    'https://www.google.com:8443/maps/place/x',
    'Mire: https://maps.app.goo.gl/AbCdEf123456',
    'https://maps.app.goo.gl/AbC dEf',
    'javascript:alert(1)//maps.app.goo.gl/x',
    `https://www.google.com/maps/place/${'a'.repeat(2048)}`,
  ])('rechaza %s', (url) => {
    expect(esEnlaceGoogleMaps(url)).toBe(false);
  });
});
