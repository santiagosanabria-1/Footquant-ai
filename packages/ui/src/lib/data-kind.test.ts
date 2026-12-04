import { DATA_KINDS } from '@footquant/types';
import { describe, expect, it } from 'vitest';
import { DATA_KIND_META } from './data-kind.js';

describe('DATA_KIND_META', () => {
  it('define etiqueta y descripción para todos los tipos de dato', () => {
    for (const kind of DATA_KINDS) {
      expect(DATA_KIND_META[kind].label.length).toBeGreaterThan(0);
      expect(DATA_KIND_META[kind].description.length).toBeGreaterThan(0);
    }
  });

  it('advierte que los datos sintéticos no son reales', () => {
    expect(DATA_KIND_META.synthetic.description).toMatch(/no corresponde a la realidad/i);
  });
});
