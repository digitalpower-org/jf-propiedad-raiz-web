'use client';

import { useEffect, useState, type MouseEvent } from 'react';
import { NextIntlClientProvider, useLocale, useMessages } from 'next-intl';
import { Alert, Group, List, SegmentedControl, Text } from '@mantine/core';
import type { PropertyDetail } from '@jf/shared-types';
import type { FormInmueble } from '@/lib/admin-inmueble-form';
import {
  camposQueSeTraducen,
  faltantesParaVistaPrevia,
  fichaPrevia,
  tarjetaPrevia,
} from '@/lib/admin-vista-previa';
import { FichaInmueble } from '@/components/catalog/FichaInmueble';
import { PropertyCardComponent } from '@/components/catalog/PropertyCard';
import styles from './VistaPreviaInmueble.module.css';

type Idioma = 'es' | 'en';
/** Diccionario completo (mismo tipo que reciben los proveedores de la app). */
type Mensajes = ReturnType<typeof useMessages>;

// Un chunk por idioma (AC7.2.4): solo se descarga el diccionario que se pide.
const cargarMensajes: Record<Idioma, () => Promise<{ default: Mensajes }>> = {
  es: () => import('../../../messages/es.json'),
  en: () => import('../../../messages/en.json'),
};

/** Diccionario del idioma de la vista previa: el de la página si coincide; si no, se carga. */
function useMensajes(idioma: Idioma): Mensajes | null {
  const localePagina = useLocale();
  const mensajesPagina = useMessages();
  const [cargados, setCargados] = useState<Partial<Record<Idioma, Mensajes>>>({});
  const propios = idioma === localePagina ? mensajesPagina : cargados[idioma];

  useEffect(() => {
    if (propios) return;
    let vigente = true;
    void cargarMensajes[idioma]().then((m) => {
      if (vigente) setCargados((previos) => ({ ...previos, [idioma]: m.default }));
    });
    return () => {
      vigente = false;
    };
  }, [idioma, propios]);

  return propios ?? null;
}

/** La vista previa no navega: un clic en un enlace sacaría al editor y perdería lo no guardado. */
function bloquearEnlaces(evento: MouseEvent<HTMLDivElement>) {
  if (evento.target instanceof Element && evento.target.closest('a')) {
    evento.preventDefault();
    evento.stopPropagation();
  }
}

interface VistaPreviaInmuebleProps {
  readonly tipo: 'tarjeta' | 'ficha';
  readonly valores: FormInmueble;
  /** Inmueble tal como está guardado (al crear, no hay). */
  readonly guardado?: PropertyDetail | undefined;
}

/**
 * Vista previa de tarjeta o de ficha (AC4.1.9) con los componentes del sitio público y el estado
 * actual del formulario, aunque no esté guardado. Alterna ES/EN.
 */
export function VistaPreviaInmueble({ tipo, valores, guardado }: VistaPreviaInmuebleProps) {
  const [idioma, setIdioma] = useState<Idioma>('es');
  const mensajes = useMensajes(idioma);
  const [ahora] = useState(() => new Date().toISOString());

  const faltan = faltantesParaVistaPrevia(valores);
  const ficha = fichaPrevia(valores, guardado, ahora);
  const seTraducen = idioma === 'en' ? camposQueSeTraducen(valores, guardado) : [];

  return (
    <div className={styles.contenedor}>
      <Group justify="space-between" wrap="wrap" gap="sm">
        <Text size="sm" c="dimmed">
          Así se verá en el sitio. Los enlaces están desactivados en la vista previa.
        </Text>
        <SegmentedControl
          aria-label="Idioma de la vista previa"
          value={idioma}
          onChange={(valor) => setIdioma(valor === 'en' ? 'en' : 'es')}
          data={[
            { value: 'es', label: 'ES' },
            { value: 'en', label: 'EN' },
          ]}
        />
      </Group>

      {seTraducen.length > 0 && (
        <Alert color="blue" variant="light" title="Traducción pendiente">
          Al guardar se traducirá automáticamente: {seTraducen.join(', ')}. Mientras tanto se
          muestra la traducción guardada o, si no hay, el español.
        </Alert>
      )}

      {!ficha ? (
        <Alert color="yellow" variant="light" title="Falta para ver la vista previa">
          <List size="sm">
            {faltan.map((f) => (
              <List.Item key={f}>{f}</List.Item>
            ))}
          </List>
        </Alert>
      ) : !mensajes ? (
        <Text size="sm" c="dimmed">
          Cargando…
        </Text>
      ) : (
        // Los clics en enlaces se anulan (ver `bloquearEnlaces`); no es un control propio.
        <div
          className={tipo === 'tarjeta' ? styles.marcoTarjeta : styles.marcoFicha}
          onClickCapture={bloquearEnlaces}
          lang={idioma}
        >
          <NextIntlClientProvider locale={idioma} messages={mensajes} timeZone="America/Bogota">
            {tipo === 'tarjeta' ? (
              <PropertyCardComponent property={tarjetaPrevia(ficha)} locale={idioma} />
            ) : (
              <FichaInmueble property={ficha} locale={idioma} />
            )}
          </NextIntlClientProvider>
        </div>
      )}
    </div>
  );
}
