import { beforeAll, expect, test } from 'vitest';
import { plateLabel, shortValue } from '../../public/js/format.js';
import { setLanguage } from '../../public/js/i18n.js';

// The texts below are the Spanish ones.
beforeAll(() => setLanguage('es-AR'));

test('a body-weight set shows its extra weight only when it has one', () => {
  expect(plateLabel('bw', { kg: null, reps: 8 })).toMatchObject({ big: 'PC', reps: '× 8', text: 'peso corporal × 8' });
  expect(plateLabel('bw', { kg: 7.5, reps: 8 })).toMatchObject({ big: '+7,5', reps: '× 8', text: 'peso corporal más 7,5 kg × 8' });
  expect(shortValue('bw', { kg: null, reps: 8 })).toBe('PC × 8');
  expect(shortValue('bw', { kg: 7.5, reps: 8 })).toBe('PC + 7,5 × 8');
});

test('a timed set shows its extra weight only when it has one', () => {
  expect(plateLabel('time', { seconds: 45 })).toMatchObject({ big: '0:45', reps: '', text: '45 segundos' });
  expect(plateLabel('time', { seconds: 45, kg: 10 })).toMatchObject({ big: '0:45', reps: '+10', text: '45 segundos con 10 kg extra' });
  expect(plateLabel('time', { seconds: 180 })).toMatchObject({ big: '3:00', text: '3 minutos' });
  expect(plateLabel('time', { seconds: 61 })).toMatchObject({ big: '1:01', text: '1 minuto 1 segundo' });
  expect(plateLabel('time', { seconds: 750 })).toMatchObject({ big: '12:30', long: true });
  expect(shortValue('time', { seconds: 45, kg: null })).toBe('0:45');
  expect(shortValue('time', { seconds: 90, kg: 10 })).toBe('1:30 + 10 kg');
});

test('a number of 5 or more characters is marked long, so the plate draws it smaller', () => {
  expect(plateLabel('kg', { kg: 40, reps: 10 }).long).toBe(false);
  expect(plateLabel('kg', { kg: 102.5, reps: 10 }).long).toBe(true);
  expect(plateLabel('bw', { kg: 17.5, reps: 10 }).long).toBe(true);
});

test('a weight set shows kg, and a set with no weight reads as body weight', () => {
  expect(shortValue('kg', { kg: 42.5, reps: 10 })).toBe('42,5 × 10');
  expect(shortValue('kg', { kg: null, reps: 10 })).toBe('PC × 10');
});
