'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import {
  ActionIcon,
  Badge,
  Button,
  Group,
  Progress,
  SimpleGrid,
  Text,
  Tooltip,
} from '@mantine/core';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ImageSquareIcon,
  StarIcon,
  TrashIcon,
  UploadSimpleIcon,
} from '@phosphor-icons/react/ssr';
import type { Foto } from '@jf/shared-types';
import {
  ErrorSubida,
  hacerPortada,
  moverFoto,
  quitarFoto,
  reintentarConfirmacion,
  subirFoto,
} from '@/lib/admin-fotos';
import { urlMedia } from '@/lib/media-url';
import styles from './FotosEditor.module.css';

interface Pendiente {
  readonly id: number;
  readonly archivo: File;
  readonly progreso: number;
  readonly error?: string | undefined;
  /** Si la subida terminó pero falló la confirmación, se reintenta solo la confirmación. */
  readonly key?: string | undefined;
}

interface FotosEditorProps {
  readonly fotos: readonly Foto[];
  readonly onChange: (fotos: Foto[]) => void;
  /** Inyectables para pruebas. */
  readonly subir?: typeof subirFoto;
  readonly reintentar?: (key: string) => Promise<Foto>;
}

const ACEPTADOS = 'image/jpeg,image/png,image/webp';

/** Derivado para la miniatura: el de 640 si existe, si no el primero. */
const miniatura = (foto: Foto) =>
  (foto.derivados.find((d) => d.ancho === 640) ?? foto.derivados[0])?.clave ?? '';

/** Fotos del inmueble (US4.2): subida con progreso, grilla, portada, orden y eliminación. */
export function FotosEditor({
  fotos,
  onChange,
  subir = subirFoto,
  reintentar = reintentarConfirmacion,
}: FotosEditorProps) {
  const [pendientes, setPendientes] = useState<Pendiente[]>([]);
  const [porEliminar, setPorEliminar] = useState<number | null>(null);
  const [arrastrando, setArrastrando] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const siguienteId = useRef(0);
  // Lista más reciente: dos subidas que terminan casi juntas no deben pisarse.
  const ultimas = useRef<readonly Foto[]>(fotos);
  useEffect(() => {
    ultimas.current = fotos;
  }, [fotos]);

  const cambiar = (nuevas: Foto[]) => {
    ultimas.current = nuevas;
    onChange(nuevas);
  };
  const actualizar = (id: number, cambios: Partial<Pendiente>) =>
    setPendientes((lista) => lista.map((p) => (p.id === id ? { ...p, ...cambios } : p)));
  const quitarPendiente = (id: number) =>
    setPendientes((lista) => lista.filter((p) => p.id !== id));

  const procesar = async (pendiente: Pendiente, intento: () => Promise<Foto>) => {
    try {
      const foto = await intento();
      cambiar([...ultimas.current, foto]); // al final: no reemplaza la portada (AC4.2.4)
      quitarPendiente(pendiente.id);
    } catch (error) {
      const mensaje =
        error instanceof ErrorSubida
          ? error.message
          : 'No se pudo subir la foto. Intente de nuevo.';
      const key = error instanceof ErrorSubida ? error.key : undefined;
      actualizar(pendiente.id, { error: mensaje, ...(key ? { key } : {}) });
    }
  };

  const agregarArchivos = async (archivos: FileList | File[] | null) => {
    if (!archivos) return;
    const nuevos = Array.from(archivos).map((archivo) => ({
      id: siguienteId.current++,
      archivo,
      progreso: 0,
    }));
    if (nuevos.length === 0) return;
    setPendientes((lista) => [...lista, ...nuevos]);
    // Una tras otra: se conserva el orden en que se eligieron.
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
      <div
        className={`${styles.zona} ${arrastrando ? styles.zonaActiva : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setArrastrando(true);
        }}
        onDragLeave={() => setArrastrando(false)}
        onDrop={(e) => {
          e.preventDefault();
          setArrastrando(false);
          void agregarArchivos(e.dataTransfer.files);
        }}
      >
        <UploadSimpleIcon size={28} aria-hidden />
        <Text size="sm" ta="center">
          Arrastre fotos aquí o elíjalas. JPG, PNG o WebP de al menos 800 px; se reducen a 2048 px
          antes de subir.
        </Text>
        <Button
          variant="default"
          size="sm"
          leftSection={<ImageSquareIcon size={18} aria-hidden />}
          onClick={() => inputRef.current?.click()}
        >
          Elegir fotos
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept={ACEPTADOS}
          multiple
          hidden
          aria-label="Elegir fotos"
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

      {fotos.length === 0 && pendientes.length === 0 && (
        <Text size="sm" c="dimmed">
          Aún no hay fotos. Para publicar el inmueble hace falta al menos una.
        </Text>
      )}

      <SimpleGrid cols={{ base: 2, sm: 3, md: 4 }} spacing="sm">
        {fotos.map((foto, i) => {
          const portada = i === 0;
          return (
            <div
              key={`${miniatura(foto)}-${i}`}
              data-testid="foto"
              className={`${styles.foto} ${portada ? styles.portada : ''}`}
            >
              <Image
                src={urlMedia(miniatura(foto))}
                alt={`Foto ${i + 1}`}
                width={640}
                height={480}
                className={styles.imagen}
              />
              {portada && (
                <Badge className={styles.insignia} variant="filled">
                  Portada
                </Badge>
              )}
              {porEliminar === i ? (
                <div className={styles.confirmar}>
                  <Text size="xs" fw={500}>
                    ¿Eliminar esta foto?
                  </Text>
                  <Group gap={4} wrap="nowrap">
                    <Button
                      size="compact-xs"
                      color="red"
                      onClick={() => {
                        cambiar(quitarFoto(ultimas.current, i));
                        setPorEliminar(null);
                      }}
                    >
                      Sí, eliminar
                    </Button>
                    <Button
                      size="compact-xs"
                      variant="default"
                      onClick={() => setPorEliminar(null)}
                    >
                      No
                    </Button>
                  </Group>
                </div>
              ) : (
                <div className={styles.acciones}>
                  <Tooltip label="Mover antes">
                    <ActionIcon
                      variant="default"
                      aria-label="Mover antes"
                      disabled={i === 0}
                      onClick={() => cambiar(moverFoto(ultimas.current, i, -1))}
                    >
                      <ArrowLeftIcon size={16} aria-hidden />
                    </ActionIcon>
                  </Tooltip>
                  {!portada && (
                    <Tooltip label="Establecer como portada">
                      <ActionIcon
                        variant="default"
                        aria-label="Establecer como portada"
                        onClick={() => cambiar(hacerPortada(ultimas.current, i))}
                      >
                        <StarIcon size={16} aria-hidden />
                      </ActionIcon>
                    </Tooltip>
                  )}
                  <Tooltip label="Eliminar">
                    <ActionIcon
                      variant="default"
                      color="red"
                      aria-label="Eliminar"
                      onClick={() => setPorEliminar(i)}
                    >
                      <TrashIcon size={16} aria-hidden />
                    </ActionIcon>
                  </Tooltip>
                  <Tooltip label="Mover después">
                    <ActionIcon
                      variant="default"
                      aria-label="Mover después"
                      disabled={i === fotos.length - 1}
                      onClick={() => cambiar(moverFoto(ultimas.current, i, 1))}
                    >
                      <ArrowRightIcon size={16} aria-hidden />
                    </ActionIcon>
                  </Tooltip>
                </div>
              )}
            </div>
          );
        })}
      </SimpleGrid>
    </div>
  );
}
