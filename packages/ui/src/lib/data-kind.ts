import type { DataKind } from '@footquant/types';

/**
 * Etiquetas visibles de cada tipo de dato (ADR-0008). Cada cifra de la UI debe
 * mostrar a qué tipo pertenece; los datos sintéticos siempre se rotulan.
 */
export const DATA_KIND_META: Record<
  DataKind,
  { readonly label: string; readonly description: string }
> = {
  observed: {
    label: 'Observado',
    description: 'Dato recibido de una fuente verificable.',
  },
  estimate: {
    label: 'Estimación',
    description: 'Salida de un modelo estadístico versionado y evaluado. No es una garantía.',
  },
  simulation: {
    label: 'Simulación',
    description: 'Resultado de una simulación con fines de investigación estadística.',
  },
  synthetic: {
    label: 'Sintético',
    description: 'Dato de demostración generado artificialmente. No corresponde a la realidad.',
  },
};
