'use client';

import { useRef, useState } from 'react';
import { Button, Group, Progress, Text } from '@mantine/core';
import { ImageSquareIcon, TrashIcon, UserCircleIcon } from '@phosphor-icons/react/ssr';
import type { Foto } from '@jf/shared-types';
import { ErrorSubida, reintentarConfirmacion, subirFoto, subirLogo } from '@/lib/admin-fotos';
import { derivadoHasta, urlMedia } from '@/lib/media-url';
import styles from './FotoIntegrante.module.css';
import { useEnLinea } from './useEnLinea';

const ACEPTADOS = 'image/jpeg,image/png,image/webp';

/** Lo que cambia entre la foto de una persona y el logo de una empresa. */
const VARIANTES = {
  foto: {
    etiqueta: 'Foto',
    palabra: 'foto',
    ayuda:
      'Opcional. JPG, PNG o WebP; el lado mayor de al menos 800 px. Sin foto se muestran las iniciales.',
    sinNombre: 'el integrante',
    Icono: UserCircleIcon,
    subir: subirFoto,
  },
  logo: {
    etiqueta: 'Logo',
    palabra: 'logo',
    ayuda:
      'Opcional. PNG con fondo transparente, de preferencia; también JPG o WebP. Sin logo se muestra el nombre.',
    sinNombre: 'la empresa',
    Icono: ImageSquareIcon,
    subir: subirLogo,
  },
} as const;

interface FotoIntegranteProps {
  readonly variante?: keyof typeof VARIANTES;
  readonly foto?: Foto | undefined;
  readonly nombre: string;
  readonly onCambio: (foto: Foto | undefined) => void;
  /** Inyectables para las pruebas. */
  readonly subir?: typeof subirFoto;
  readonly reintentar?: typeof reintentarConfirmacion;
}

/**
 * Foto de un integrante del equipo (AC4.5.2) o logo de una empresa aliada (US4.7): una sola, con el flujo de subida de US1.8/US1.9.
 * Reemplazarla o quitarla solo cambia el formulario; el backend borra los derivados viejos al
 * guardar.
 */
export function FotoIntegrante({
  variante = 'foto',
  foto,
  nombre,
  onCambio,
  subir = VARIANTES[variante].subir,
  reintentar = reintentarConfirmacion,
}: FotoIntegranteProps) {
  const { etiqueta, palabra, ayuda, sinNombre, Icono } = VARIANTES[variante];
  const enLinea = useEnLinea(); // AC7.5.6: sin conexión no se sube
  const inputRef = useRef<HTMLInputElement>(null);
  const [progreso, setProgreso] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Subida terminada cuya confirmación falló: se puede reintentar sin volver a subir (AC4.2.6).
  const [clavePendiente, setClavePendiente] = useState<string | null>(null);

  const conManejo = async (accion: () => Promise<Foto>) => {
    setError(null);
    setProgreso(0);
    try {
      onCambio(await accion());
      setClavePendiente(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo subir la foto. Intente de nuevo.');
      setClavePendiente(
        e instanceof ErrorSubida && e.etapa === 'confirmacion' ? (e.key ?? null) : null,
      );
    } finally {
      setProgreso(null);
    }
  };

  const miniatura = foto ? derivadoHasta(foto.derivados, 320) : undefined;
  const subiendo = progreso !== null;
  const quien = nombre.trim() || sinNombre;

  return (
    <div className={styles.foto}>
      {miniatura ? (
        // eslint-disable-next-line @next/next/no-img-element -- miniatura del derivado ya generado
        <img
          src={urlMedia(miniatura.clave)}
          alt={`${etiqueta} de ${quien}`}
          width={72}
          height={72}
          className={variante === 'logo' ? styles.logo : styles.miniatura}
        />
      ) : (
        <div className={styles.sinFoto} aria-hidden="true">
          <Icono size={40} />
        </div>
      )}

      <div className={styles.controles}>
        <Text size="sm" fw={500}>
          {etiqueta}
        </Text>
        <Text size="xs" c="dimmed">
          {ayuda}
        </Text>
        <Group gap="xs" mt={4}>
          <Button
            variant="default"
            size="xs"
            leftSection={<ImageSquareIcon size={16} aria-hidden />}
            onClick={() => inputRef.current?.click()}
            disabled={subiendo || !enLinea}
          >
            {`${foto ? 'Reemplazar' : 'Subir'} ${palabra}`}
          </Button>
          {foto && (
            <Button
              variant="subtle"
              color="red"
              size="xs"
              leftSection={<TrashIcon size={16} aria-hidden />}
              onClick={() => onCambio(undefined)}
              disabled={subiendo}
            >
              Quitar {palabra}
            </Button>
          )}
        </Group>
        <input
          ref={inputRef}
          type="file"
          accept={ACEPTADOS}
          hidden
          aria-label={`Elegir ${palabra} de ${quien}`}
          onChange={(e) => {
            const archivo = e.target.files?.[0];
            e.target.value = '';
            if (archivo) void conManejo(() => subir(archivo, setProgreso));
          }}
        />
        {subiendo && (
          <Progress value={progreso} size="sm" mt="xs" aria-label="Progreso de la subida" />
        )}
        {error && (
          <Group gap="xs" mt="xs" role="alert">
            <Text size="sm" c="red">
              {error}
            </Text>
            {clavePendiente && (
              <Button
                variant="subtle"
                size="compact-xs"
                disabled={!enLinea}
                onClick={() => void conManejo(() => reintentar(clavePendiente))}
              >
                Reintentar
              </Button>
            )}
          </Group>
        )}
      </div>
    </div>
  );
}
