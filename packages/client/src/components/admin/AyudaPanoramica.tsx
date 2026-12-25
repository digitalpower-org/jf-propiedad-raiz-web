'use client';

import { useState } from 'react';
import { Button, Group, Modal, Text, Textarea } from '@mantine/core';
import { CopyIcon } from '@phosphor-icons/react/ssr';
import {
  PROMPT_CORRECCION_PANORAMICA,
  PROMPT_PANORAMICA,
  URL_GEMINI,
} from '@/lib/prompt-panoramica';
import styles from './AyudaPanoramica.module.css';

type Resultado =
  | { readonly tipo: 'copiado'; readonly mensaje: string }
  | { readonly tipo: 'fallo'; readonly texto: string };

/**
 * Ayuda para armar una panorámica con Gemini a partir de fotos normales (AC4.3.7): pasos y botones
 * que copian los prompts. La persona usa su propia cuenta de Gemini; el panel no envía nada.
 */
export function AyudaPanoramica() {
  const [abierta, setAbierta] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);

  const cerrar = () => {
    setAbierta(false);
    setResultado(null);
  };
  const copiar = async (texto: string, mensaje: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      setResultado({ tipo: 'copiado', mensaje });
    } catch {
      // Sin permiso o sin portapapeles: se muestra el texto para copiarlo a mano.
      setResultado({ tipo: 'fallo', texto });
    }
  };

  return (
    <>
      <Button variant="subtle" size="sm" onClick={() => setAbierta(true)}>
        Crear una con Gemini
      </Button>
      <Modal
        opened={abierta}
        onClose={cerrar}
        title="Crear una panorámica con Gemini"
        size="lg"
        centered
      >
        <ol className={styles.pasos}>
          <li>
            Ordene el espacio y retire personas, mascotas y fotos familiares. En el celular, use el
            lente <strong>0,5x</strong> en formato <strong>3:4</strong> (en el iPhone, 4:3).
          </li>
          <li>
            Párese en el centro con el celular vertical y tome <strong>entre 6 y 8 fotos</strong>{' '}
            girando hacia la derecha, como si el celular estuviera unido a un poste. Cada una debe
            repetir un tercio de la anterior. Si quiere, agregue al final una al techo y una al
            piso.
          </li>
          <li>
            Copie el prompt. En Gemini, abra un <strong>chat nuevo</strong> por cada espacio,
            adjunte las fotos en orden y pegue el prompt sin cambiarle nada.
          </li>
          <li>
            Compare el resultado con sus fotos: puertas, ventanas, muebles y fondo de los pasillos.
            Si algo está mal, copie la corrección, escriba el error entre los corchetes y envíela en
            el mismo chat. <strong>Si no es fiel al inmueble, no la publique.</strong>
          </li>
          <li>
            Descargue la imagen completa, no una captura, y súbala aquí. Debe ser JPG con proporción
            2:1.
          </li>
        </ol>
        {/* Antes de los botones: debajo quedaría fuera de la vista en el celular. */}
        {resultado?.tipo === 'copiado' && (
          <Text role="status" size="sm" mb="sm">
            {resultado.mensaje}
          </Text>
        )}
        {resultado?.tipo === 'fallo' && (
          <>
            <Text role="alert" size="sm" c="red" mb="xs">
              No se pudo copiar. Seleccione el texto y cópielo a mano.
            </Text>
            <Textarea
              aria-label="Texto para copiar"
              value={resultado.texto}
              readOnly
              rows={8}
              mb="sm"
              onFocus={(e) => e.currentTarget.select()}
            />
          </>
        )}
        <Group gap="sm">
          <Button
            leftSection={<CopyIcon size={18} aria-hidden />}
            onClick={() => void copiar(PROMPT_PANORAMICA, 'Prompt copiado. Péguelo en Gemini.')}
          >
            Copiar prompt
          </Button>
          <Button
            variant="default"
            onClick={() =>
              void copiar(
                PROMPT_CORRECCION_PANORAMICA,
                'Corrección copiada. Escriba el error entre los corchetes.',
              )
            }
          >
            Copiar corrección
          </Button>
          <Button
            component="a"
            variant="default"
            href={URL_GEMINI}
            target="_blank"
            rel="noopener noreferrer"
          >
            Abrir Gemini
          </Button>
        </Group>
      </Modal>
    </>
  );
}
