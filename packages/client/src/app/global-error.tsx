'use client';

import './globals.css';
import { ErrorScreen } from '@/components/errors/ErrorScreen';
import { digestDe } from '@/components/errors/digest';

/**
 * AC5.4.8: fallo del layout raíz. Reemplaza el layout, así que no hay traducciones ni idioma: el
 * texto va en ambos idiomas.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = digestDe(error);
  return (
    <html lang="es">
      <body>
        <title>Error | JF Propiedad Raíz</title>
        <ErrorScreen
          title="Algo salió mal / Something went wrong"
          body="No pudimos mostrar esta página. / We couldn't display this page."
          retryLabel="Reintentar / Try again"
          homeLabel="Ir al inicio / Go to homepage"
          homeHref="/"
          reference={digest ? `Código de referencia / Reference code: ${digest}` : undefined}
          onRetry={retry}
          logo="siempre"
        />
      </body>
    </html>
  );
}
