import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * UNA HOJA QUE NO SE PUEDE QUEDAR DENTRO DE LA PANTALLA
 * =====================================================
 * «El botón de exportar PDF en antropometría me exporta el Plan, no el informe
 * de composición corporal.»
 *
 * La regla de impresión esconde el bloque `screen-only` **entero**, y un
 * `print-only` metido dentro de él se esconde con él: `display: block` dentro
 * de un `display: none` no se pinta. La pestaña de antropometría pone su
 * informe fuera de *su* `screen-only`, pero toda la ficha del cliente está
 * dentro de otro, así que el informe se quedaba oculto igual y lo único que
 * salía por la impresora era el plan, que sí cuelga de la raíz.
 *
 * Arreglarlo moviendo el JSX hacia arriba obligaría a sacar de la pestaña los
 * cálculos de la medición abierta. Esto es lo mismo sin mudanza: el contenido
 * se pinta como hijo de `<body>`, donde ningún `screen-only` lo tapa, pero se
 * escribe donde se entiende, al lado de lo que enseña.
 */
export function HojaImprimible({ children }: { children: ReactNode }) {
  if (typeof document === 'undefined') return null;
  return createPortal(<div className="print-only">{children}</div>, document.body);
}
