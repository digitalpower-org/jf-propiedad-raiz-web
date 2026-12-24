'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { Button, Group, Progress, SimpleGrid, Text } from '@mantine/core';
import { PanoramaIcon, TrashIcon } from '@phosphor-icons/react/ssr';
import type { Panorama } from '@jf/shared-types';
import { reintentarPanorama, subirPanorama } from '@/lib/admin-fotos';
import { MAX_PANORAMAS } from '@/lib/admin-inmueble-form';
import { urlMedia } from '@/lib/media-url';
import styles from './PanoramasEditor.module.css';
import { AyudaPanoramica } from './AyudaPanoramica';
import { useAvisoDatosMoviles } from './AvisoDatosMoviles';
import { useSubidas } from './useSubidas';
import { useEnLinea } from './useEnLinea';

interface PanoramasEditorProps {
  readonly panoramas: readonly Panorama[];
  readonly onChange: (panoramas: Panorama[]) => void;
  /** Inyectables para pruebas. */
  readonly subir?: typeof subirPanorama;
  readonly reintentar?: (key: string) => Promise<Panorama>;
}

/** Derivado para la miniatura: el de 640 si existe, si no el primero. */
const miniatura = (panorama: Panorama) =>
  (panorama.derivados.find((d) => d.ancho === 640) ?? panorama.derivados[0])?.clave ?? '';

/**
 * Panorámicas 360° del inmueble (AC4.3.3–AC4.3.6): bloque aparte de la grilla de fotos, JPG 2:1,
 * como máximo tres. Con tres, el botón de subir queda deshabilitado (AC4.3.4).
 */
export function PanoramasEditor({
  panoramas,
  onChange,
  subir = subirPanorama,
  reintentar = reintentarPanorama,
}: PanoramasEditorProps) {
  const [porEliminar, setPorEliminar] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // Lista más reciente: dos subidas que terminan casi juntas no deben pisarse.
  const ultimas = useRef<readonly Panorama[]>(panoramas);
  useEffect(() => {
    ultimas.current = panoramas;
  }, [panoramas]);

  const cambiar = (nuevas: Panorama[]) => {
    ultimas.current = nuevas;
    onChange(nuevas);
  };
  const subidas = useSubidas<Panorama>({
    subir,
    reintentar,
    alTerminar: (nuevas) => cambiar([...ultimas.current, ...nuevas].slice(0, MAX_PANORAMAS)),
    mensajeError: 'No se pudo subir la panorámica. Intente de nuevo.',
  });
  const { pendientes } = subidas;
  // AC7.5.6: sin conexión no se sube; lo ya cargado se conserva.
  const enLinea = useEnLinea();

  // Las que están subiendo también ocupan cupo.
  const ocupadas = panoramas.length + pendientes.filter((p) => !p.error).length;
  const lleno = ocupadas >= MAX_PANORAMAS;

  // Más de 2 desde el celular con datos móviles: pregunta antes (US7.5).
  const { filtrar, aviso } = useAvisoDatosMoviles('panorámicas');
  const agregarArchivos = (archivos: FileList | null) => {
    if (!archivos || !enLinea) return;
    // Solo las que caben: nunca se pasa de tres (AC4.3.4).
    const caben = Array.from(archivos).slice(0, Math.max(0, MAX_PANORAMAS - ocupadas));
    filtrar(caben, (elegidas) => void subidas.agregar(elegidas));
  };

  return (
    <div className={styles.contenedor}>
      {aviso}
      <div className={`${styles.zona} ${lleno ? styles.zonaLlena : ''}`}>
        <Text size="sm" ta="center">
          {lleno
            ? `Ya tiene ${MAX_PANORAMAS} panorámicas, el máximo. Quite una para subir otra.`
            : `Fotos 360° en JPG con proporción 2:1 (el ancho, el doble del alto). Hasta ${MAX_PANORAMAS}.`}
        </Text>
        <Button
          variant="default"
          size="sm"
          leftSection={<PanoramaIcon size={18} aria-hidden />}
          disabled={lleno || !enLinea}
          onClick={() => inputRef.current?.click()}
        >
          Subir panorámica
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg"
          multiple
          hidden
          disabled={lleno || !enLinea}
          aria-label="Elegir panorámicas"
          onChange={(e) => {
            agregarArchivos(e.target.files);
            e.target.value = '';
          }}
        />
        {!lleno && <AyudaPanoramica />}
      </div>

      {pendientes.map((p) => (
        <div key={p.id} className={styles.pendiente}>
          {p.error ? (
            <div role="alert" className={styles.errorFila}>
              <Text size="sm" c="red">
                {p.archivo.name}: {p.error}
              </Text>
              <Group gap="xs" wrap="nowrap">
                <Button
                  size="xs"
                  variant="default"
                  disabled={!enLinea}
                  onClick={() => void subidas.reintentar(p)}
                >
                  Reintentar
                </Button>
                <Button
                  size="xs"
                  variant="subtle"
                  color="gray"
                  onClick={() => subidas.descartar(p.id)}
                >
                  Descartar
                </Button>
              </Group>
            </div>
          ) : (
            <>
              <Text size="xs" c="dimmed">
                Subiendo {p.archivo.name}…
              </Text>
              <Progress value={p.progreso} aria-label={`Subiendo ${p.archivo.name}`} />
            </>
          )}
        </div>
      ))}

      {panoramas.length > 0 && (
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
          {panoramas.map((panorama, i) => (
            <div
              key={`${miniatura(panorama)}-${i}`}
              data-testid="panorama"
              className={styles.panorama}
            >
              <Image
                src={urlMedia(miniatura(panorama), 'panorama')}
                alt={`Panorámica ${i + 1}`}
                width={640}
                height={320}
                className={styles.imagen}
              />
              <div className={styles.acciones}>
                {porEliminar === i ? (
                  <>
                    <Text size="xs" fw={500}>
                      ¿Quitar esta panorámica?
                    </Text>
                    <Group gap={4} wrap="nowrap">
                      <Button
                        size="compact-xs"
                        color="red"
                        onClick={() => {
                          cambiar(ultimas.current.filter((_, j) => j !== i));
                          setPorEliminar(null);
                        }}
                      >
                        Sí, quitar
                      </Button>
                      <Button
                        size="compact-xs"
                        variant="default"
                        onClick={() => setPorEliminar(null)}
                      >
                        No
                      </Button>
                    </Group>
                  </>
                ) : (
                  <>
                    <Text size="xs">Panorámica {i + 1}</Text>
                    <Button
                      size="compact-xs"
                      variant="default"
                      color="red"
                      leftSection={<TrashIcon size={14} aria-hidden />}
                      onClick={() => setPorEliminar(i)}
                    >
                      Quitar
                    </Button>
                  </>
                )}
              </div>
            </div>
          ))}
        </SimpleGrid>
      )}
    </div>
  );
}
