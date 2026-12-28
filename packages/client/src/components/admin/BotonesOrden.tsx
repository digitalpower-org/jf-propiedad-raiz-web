import { ActionIcon, Group, Tooltip } from '@mantine/core';
import { ArrowDownIcon, ArrowUpIcon, TrashIcon } from '@phosphor-icons/react/ssr';

interface BotonesOrdenProps {
  readonly que: string;
  readonly i: number;
  readonly total: number;
  readonly onMover: (paso: -1 | 1) => void;
  /** Sin esta función, el elemento no se puede quitar. */
  readonly onEliminar: (() => void) | undefined;
}

/** Subir, bajar y quitar un elemento de una lista del editor. */
export function BotonesOrden({ que, i, total, onMover, onEliminar }: BotonesOrdenProps) {
  return (
    <Group gap={6} wrap="nowrap">
      <Tooltip label="Mover arriba">
        <ActionIcon
          variant="default"
          aria-label={`Mover ${que} ${i + 1} arriba`}
          disabled={i === 0}
          onClick={() => onMover(-1)}
        >
          <ArrowUpIcon size={16} aria-hidden />
        </ActionIcon>
      </Tooltip>
      <Tooltip label="Mover abajo">
        <ActionIcon
          variant="default"
          aria-label={`Mover ${que} ${i + 1} abajo`}
          disabled={i === total - 1}
          onClick={() => onMover(1)}
        >
          <ArrowDownIcon size={16} aria-hidden />
        </ActionIcon>
      </Tooltip>
      <Tooltip label="Quitar">
        <ActionIcon
          variant="subtle"
          color="red"
          aria-label={`Quitar ${que} ${i + 1}`}
          disabled={!onEliminar}
          onClick={onEliminar}
        >
          <TrashIcon size={16} aria-hidden />
        </ActionIcon>
      </Tooltip>
    </Group>
  );
}
