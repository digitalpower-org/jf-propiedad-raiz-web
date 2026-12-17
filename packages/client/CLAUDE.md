@AGENTS.md

## Estilos (obligatorio)

Todo cambio visual del cliente, incluido el panel `/admin`, sigue `docs/DESIGN-SYSTEM.md` (lujo silencioso editorial): tokens de `src/app/globals.css`, títulos con `composes` de `src/components/ui/Editorial.module.css`, solo CSS Modules (nunca Tailwind). `src/lib/estilos-estandar.test.ts` falla ante colores, espaciados de letra, familias, tamaños o radios sueltos. Si algo nuevo no encaja, primero se actualiza `DESIGN-SYSTEM.md` (y el token en `globals.css`) y después el código.
