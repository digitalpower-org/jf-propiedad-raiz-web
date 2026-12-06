'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { Button, Group, Progress, SimpleGrid, Text } from '@mantine/core';
import { PanoramaIcon, TrashIcon } from '@phosphor-icons/react/ssr';
import type { Panorama } from '@jf/shared-types';
import { ErrorSubida, reintentarPanorama, subirPanorama } from '@/lib/admin-fotos';
import { MAX_PANORAMAS } from '@/lib/admin-inmueble-form';
import { urlMedia } from '@/lib/media-url';
import styles from './PanoramasEditor.module.css';

interface Pendiente {
  readonly id: number;
  readonly archivo: File;
  readonly progreso: number;
  readonly error?: string | undefined;
  /** Si la subida terminó pero falló la confirmación, se reintenta solo la confirmación. */
  readonly key?: string | undefined;
}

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
  const [pendientes, setPendientes] = useState<Pendiente[]>([]);
  const [porEliminar, setPorEliminar] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const siguienteId = useRef(0);
  // Lista más reciente: dos subidas que terminan casi juntas no deben pisarse.
  const ultimas = useRef<readonly Panorama[]>(panoramas);
  useEffect(() => {
    ultimas.current = panoramas;
  }, [panoramas]);

  // Las que están subiendo también ocupan cupo.
  const ocupadas = panoramas.length + pendientes.filter((p) => !p.error).length;
  const lleno = ocupadas >= MAX_PANORAMAS;

  const cambiar = (nuevas: Panorama[]) => {
    ultimas.current = nuevas;
    onChange(nuevas);
  };
  const actualizar = (id: number, cambios: Partial<Pendiente>) =>
    setPendientes((lista) => lista.map((p) => (p.id === id ? { ...p, ...cambios } : p)));
  const quitarPendiente = (id: number) =>
    setPendientes((lista) => lista.filter((p) => p.id !== id));

  const procesar = async (pendiente: Pendiente, intento: () => Promise<Panorama>) => {
    try {
      const panorama = await intento();
      cambiar([...ultimas.current, panorama].slice(0, MAX_PANORAMAS));
      quitarPendiente(pendiente.id);
    } catch (error) {
      const mensaje =
        error instanceof ErrorSubida
          ? error.message
          : 'No se pudo subir la panorámica. Intente de nuevo.';
      const key = error instanceof ErrorSubida ? error.key : undefined;
      actualizar(pendiente.id, { error: mensaje, ...(key ? { key } : {}) });
    }
  };

  const agregarArchivos = async (archivos: FileList | null) => {
    if (!archivos) return;
    // Solo las que caben: nunca se pasa de tres (AC4.3.4).
    const nuevos = Array.from(archivos)
      .slice(0, Math.max(0, MAX_PANORAMAS - ocupadas))
      .map((archivo) => ({ id: siguienteId.current++, archivo, progreso: 0 }));
    if (nuevos.length === 0) return;
    setPendientes((lista) => [...lista, ...nuevos]);
    for (const p of nuevos) {
      await procesar(p, () => subir(p.archivo, (progreso) => actualizar(p.id, { progreso })));
    }
  };

  const reintentarPendiente = (p: Pendiente) => {
    actualizar(p.id, { error: undefined, progreso: 0 });
    void procesar(p, () =>
      p.key ? reintentar(p.key) : subir(p.archivo, (progreso) => actualizar(p.id, { progreso })),
    );
  };

  return (
    <div className={styles.contenedor}>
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
          disabled={lleno}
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
          disabled={lleno}
          aria-label="Elegir panorámicas"
          onChange={(e) => {
            void agregarArchivos(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {pendientes.map((p) => (
        <div key={p.id} className={styles.pendiente}>
          {p.error ? (
            <div role="alert" className={styles.errorFila}>
              <Text size="sm" c="red">
                {p.archivo.name}: {p.error}
              </Text>
              <Group gap="xs" wrap="nowrap">
                <Button size="xs" variant="default" onClick={() => reintentarPendiente(p)}>
                  Reintentar
                </Button>
                <Button
                  size="xs"
                  variant="subtle"
                  color="gray"
                  onClick={() => quitarPendiente(p.id)}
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
