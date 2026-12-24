/**
 * Prompts para armar una panorámica 360° con Gemini a partir de fotos normales (AC4.3.7). La
 * persona los copia desde el editor y los pega en su propia cuenta: el sitio no llama a Gemini.
 * El método está explicado en `ADMIN-GUIDE.md` §7.
 */
export const PROMPT_PANORAMICA = `# TAREA
Une las fotos adjuntas en UNA sola panorámica esférica 360° × 180° en proyección equirectangular, lista para un visor 360°. Es la foto de un inmueble real que se va a vender o arrendar: debe mostrar el espacio exactamente como es. La fidelidad importa más que la belleza.

# FOTOS ADJUNTAS
- Todas son del mismo espacio, tomadas desde el mismo punto, a la altura de los ojos, con lente gran angular y el celular vertical.
- Las primeras 8 están en orden, girando hacia la derecha, unos 45° entre una y otra. La foto 8 se conecta con la foto 1 y cierra el círculo.
- Si hay más, son: una hacia el techo, una hacia el piso y, a veces, una hacia el fondo de un pasillo o de una puerta abierta. Reconócelas por su contenido.
- Un mismo objeto puede aparecer en varias fotos. En el resultado debe aparecer una sola vez.

# GEOMETRÍA
1. Proporción exacta 2:1: el ancho es el doble del alto. Usa la resolución más alta disponible, idealmente 4096 × 2048 o más.
2. El ancho completo cubre 360° y el alto completo cubre 180°, desde el techo justo encima de la cámara hasta el piso justo debajo.
3. El horizonte es una línea recta y horizontal, exactamente a la mitad de la altura.
4. Las líneas verticales reales (esquinas, marcos, columnas) quedan verticales. Las horizontales se curvan solo lo que exige la proyección equirectangular.
5. El borde izquierdo y el derecho son el mismo punto del espacio: deben continuar uno en el otro sin corte, salto de color ni objetos partidos.
6. El centro de la foto 1 queda en el centro de la imagen.
7. La imagen ocupa todo el lienzo, sin bordes negros, marcos ni zonas vacías.

# FIDELIDAD (LO MÁS IMPORTANTE)
1. Usa solo lo que se ve en las fotos.
2. NO agregues nada: ni puertas, ventanas, muebles, lámparas, tomacorrientes, cuadros, plantas o habitaciones.
3. NO quites nada, aunque parezca desorden o decoración temporal: conserva muebles, objetos, adornos, cables, interruptores y tomacorrientes.
4. NO muevas, dupliques, cambies de tamaño ni reemplaces objetos.
5. Conserva la cantidad exacta y la posición de puertas, ventanas, lámparas, interruptores, tomacorrientes, gabinetes y electrodomésticos.
6. Conserva los materiales, colores, texturas y el patrón de pisos y muros.
7. Conserva los defectos reales del inmueble: manchas, grietas, humedades y desgaste. No remodeles ni embellezcas.
8. No hagas que el espacio parezca más grande, más alto ni más profundo.
9. Conserva lo que se ve por las ventanas tal como está en las fotos.
10. Si un pasillo o una puerta abierta no deja ver el fondo, déjalo en penumbra como en la foto. No inventes lo que hay allí.
11. Si alguna parte del techo o del piso no aparece en ninguna foto, continúa el mismo material de alrededor, liso y sin objetos nuevos.

# CORRECCIONES PERMITIDAS (SOLO ESTAS)
- Quitar brillos, velos y reflejos causados por el lente de la cámara. Conserva los reflejos reales sobre pisos, mesones y vidrios.
- Igualar la exposición y el balance de blancos entre las fotos, con un resultado natural.
- Corregir la distorsión del lente y ocultar las uniones.
- Quitar del piso los pies o la sombra de quien tomó la foto, continuando el mismo piso.

# PROHIBIDO EN EL RESULTADO
Texto, logos o marcas de agua añadidos, collage, varias imágenes, efecto «planeta pequeño», ojo de pez, estilo ilustración o render, filtros y desenfoque artístico.

# REVISIÓN ANTES DE ENTREGAR
Compara el resultado con cada foto y corrige lo que no cumpla:
- Puertas, ventanas, lámparas y tomacorrientes: misma cantidad y mismo lugar.
- Ningún objeto falta, sobra o está repetido.
- Los bordes izquierdo y derecho coinciden.
- El horizonte está recto y a la mitad.
- La proporción es 2:1.

# ENTREGA
Entrega solo la imagen final. Si las fotos no alcanzan para cubrir los 360°, NO inventes la parte que falta: no generes la imagen y dime qué foto debo tomar.`;

/** Para corregir un error puntual en el mismo chat; lo que va entre corchetes se reemplaza. */
export const PROMPT_CORRECCION_PANORAMICA = `Corrige SOLO esto en la panorámica: [por ejemplo: falta el tomacorriente a la izquierda del mueble, como se ve en la foto 5]. Usa las fotos originales como referencia. No cambies nada más. Conserva la proporción 2:1, la resolución, el horizonte y la unión entre los bordes izquierdo y derecho.`;

export const URL_GEMINI = 'https://gemini.google.com/app';
