// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { AnthroTab } from '../anthro/AnthroTab';
import { useAppStore } from '../../store/useAppStore';
import { tomasDelInforme } from '../../utils/seguimientoEnTabla';
import type { Medicion } from '../../types/anthropometry';
import type { Client } from '../../types/client';

afterEach(cleanup);

/**
 * «QUE LA PERSONA VEA CÓMO HA SIDO LA EVOLUCIÓN DESDE EL INICIO»
 *
 * El informe llevaba un bloque de tres columnas —hoy, desde la anterior,
 * desde la primera— y eso son dos saltos, no una línea. Lo que se mira con la
 * clienta delante es dónde empezó, dónde está y qué hizo por el camino.
 *
 * Ahora lleva una segunda hoja con la tabla entera: una columna por toma, las
 * mismas filas que la tabla de la consulta, y al final cuánto se ha movido en
 * total. Y como un folio no se desplaza, caben cuatro tomas: la primera y las
 * tres últimas.
 */

const CLIENTA = {
  id: 'c1',
  nombre: 'Ana Torres',
  sexo: 'mujer',
  peso: 62,
  altura: 165,
  fechaNacimiento: '1994-05-10',
} as unknown as Client;

const medicion = (fecha: string, peso: number, triceps: number): Medicion =>
  ({
    id: `m-${fecha}`,
    clientId: 'c1',
    fecha,
    peso,
    talla: 165,
    pliegues: {
      triceps,
      subscapular: 14,
      supraespinal: 10,
      abdominal: 20,
      muslo: 25,
      medial_pierna: 15,
      biceps: 8,
      cresta_iliaca: 16,
    },
    perimetros: { cintura: 74, cadera: 98, brazo_relajado: 27 },
    diametros: { humero: 6.2, femur: 9, biestiloideo: 5.1 },
  }) as unknown as Medicion;

/** Seis visitas: el caso de quien lleva mucho tiempo. */
const SEIS = [
  medicion('2026-01-10', 70, 24),
  medicion('2026-03-10', 68, 22),
  medicion('2026-05-10', 67, 21),
  medicion('2026-07-10', 66, 20),
  medicion('2026-09-10', 64, 19),
  medicion('2026-11-10', 62, 18),
];

const pintar = (ms: Medicion[]) => {
  useAppStore.setState({ mediciones: ms });
  return render(<AnthroTab client={CLIENTA} onClientChange={() => {}} />);
};

/** La hoja impresa, que es lo que se le da a la clienta. */
const laHoja = () => {
  const paginas = [...document.querySelectorAll('.print-page')];
  return paginas.map((p) => p.textContent ?? '').join('\n');
};

beforeEach(() => {
  useAppStore.setState({ mediciones: [] });
});

describe('Quién entra en la hoja de evolución', () => {
  it('con cuatro tomas o menos, todas', () => {
    const { tomas, omitidas } = tomasDelInforme(SEIS.slice(0, 3));
    expect(tomas.map((m) => m.fecha)).toEqual(['2026-01-10', '2026-03-10', '2026-05-10']);
    expect(omitidas).toBe(0);
  });

  /*
   * No son las cuatro últimas: quitar la primera es quitar el punto de
   * partida, que es justo lo que la clienta quiere ver.
   */
  it('con más, la primera y las tres últimas', () => {
    const { tomas, omitidas } = tomasDelInforme(SEIS);
    expect(tomas.map((m) => m.fecha)).toEqual([
      '2026-01-10',
      '2026-07-10',
      '2026-09-10',
      '2026-11-10',
    ]);
    expect(omitidas).toBe(2);
  });

  it('y el orden no depende de cómo vengan guardadas', () => {
    const revueltas = [SEIS[3], SEIS[0], SEIS[5], SEIS[1]];
    expect(tomasDelInforme(revueltas).tomas.map((m) => m.fecha)).toEqual([
      '2026-01-10',
      '2026-03-10',
      '2026-07-10',
      '2026-11-10',
    ]);
  });
});

describe('La hoja de evolución', () => {
  it('va en su propia página', () => {
    pintar(SEIS);
    expect(document.querySelectorAll('.print-page').length).toBe(2);
    expect(laHoja()).toContain('Cómo has ido cambiando');
  });

  it('con una columna por toma, con su fecha', () => {
    pintar(SEIS);
    const hoja = laHoja();
    expect(hoja).toContain('10/01/26');
    expect(hoja).toContain('10/11/26');
    // Las intermedias que no caben no salen.
    expect(hoja).not.toContain('10/03/26');
  });

  it('y dice cuántas visitas se quedaron fuera, en vez de saltárselas callando', () => {
    pintar(SEIS);
    expect(laHoja()).toMatch(/2 visitas intermedias/);
  });

  /*
   * Lo que pedía desde el principio: los mm de cada punto, no sólo la suma.
   * Son las mismas filas que la tabla de la consulta.
   */
  it('lleva cada pliegue y cada perímetro, no sólo las sumas', () => {
    pintar(SEIS);
    const hoja = laHoja();
    expect(hoja).toContain('Tríceps');
    expect(hoja).toContain('Muslo frontal');
    expect(hoja).toContain('Cintura (mínimo)');
    expect(hoja).toContain('Σ 6 pliegues');
  });

  /* Lo que de verdad se viene a ver: cuánto se ha movido en total. */
  it('y cuánto se ha movido desde la primera toma', () => {
    pintar(SEIS);
    const hoja = laHoja();
    expect(hoja).toContain('Desde el inicio');
    // 70 kg en enero, 62 en noviembre.
    expect(hoja).toContain('-8.0');
    // Tríceps de 24 a 18 mm.
    expect(hoja).toContain('-6.0');
  });

  /* El resumen de tres columnas sobraba: lo mismo, peor contado. */
  it('y sustituye al bloque de «hoy / anterior / primera»', () => {
    pintar(SEIS);
    expect(laHoja()).not.toContain('Cómo va cambiando');
  });
});

describe('Con una sola visita', () => {
  it('no hay evolución que enseñar', () => {
    pintar([SEIS[0]]);
    expect(document.querySelectorAll('.print-page').length).toBe(1);
    expect(laHoja()).not.toContain('Cómo has ido cambiando');
  });
});

describe('Con dos visitas', () => {
  it('ya se enseña la línea entera, desde el inicio', () => {
    pintar(SEIS.slice(0, 2));
    const hoja = laHoja();
    expect(hoja).toContain('Cómo has ido cambiando');
    expect(hoja).toContain('desde el inicio');
    expect(hoja).not.toMatch(/visitas intermedias/);
  });
});
