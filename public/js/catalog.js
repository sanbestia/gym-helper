// The built-in exercises (docs/design/data.md, Exercise catalog). Their name, kind and muscles
// are fixed: the user changes only the step and how the weight is logged, which depend on the
// gym. The names are in the language tables (`ex.<id>`).
// Some ids are older than the catalog: they are the ids that the sheet import gave, kept so
// that past sessions and routines still point to them. A new id must not be the id of an
// exercise that a user made (those start with `u-` since the catalog exists).
import { allTables, t } from './i18n.js';

export const DEFAULT_STEP = { kg: 2.5, bw: 1, time: 5, cardio: 0.5 };
const BOTH = 'total de ambas mancuernas';
const PLATES = 'discos';
const BODY = 'peso corporal';
const RUN = { p: ['quadriceps', 'hamstrings', 'calves', 'gluteus_maximus'], s: ['hip_flexors', 'abs'] };

// [id, kind, main muscles, secondary muscles, how the weight is logged]
const ENTRIES = [
  // Chest
  ['press-horizontal', 'kg', ['pectorals'], ['anterior_delts', 'triceps']],
  ['press-de-banca-plano-con-mancuernas', 'kg', ['pectorals'], ['anterior_delts', 'triceps'], BOTH],
  ['press-banca-inclinada-30', 'kg', ['pectorals'], ['anterior_delts', 'triceps']],
  ['press-de-banca-inclinado-con-mancuernas', 'kg', ['pectorals'], ['anterior_delts', 'triceps'], BOTH],
  ['press-banca-declinada', 'kg', ['pectorals'], ['triceps', 'anterior_delts']],
  ['press-de-pecho-en-maquina', 'kg', ['pectorals'], ['anterior_delts', 'triceps']],
  ['aperturas-mariposa', 'kg', ['pectorals'], ['anterior_delts']],
  ['aperturas-declinadas-con-mancuerna-x', 'kg', ['pectorals'], ['anterior_delts'], BOTH],
  ['cruce-de-poleas', 'kg', ['pectorals'], ['anterior_delts']],
  ['flexiones-de-brazos', 'bw', ['pectorals', 'triceps'], ['anterior_delts', 'abs'], BODY],
  ['fondos-en-paralelas', 'bw', ['pectorals', 'triceps'], ['anterior_delts'], BODY],
  // Back
  ['dominadas', 'bw', ['lats', 'teres_rotator'], ['biceps', 'mid_lower_traps', 'posterior_delts', 'forearm_flexors'], BODY],
  ['dominadas-supinas', 'bw', ['lats', 'biceps'], ['mid_lower_traps', 'teres_rotator', 'forearm_flexors'], BODY],
  ['jalon-al-pecho-prono-agarre-medio', 'kg', ['lats'], ['biceps', 'mid_lower_traps', 'teres_rotator']],
  ['jalon-al-pecho-supino', 'kg', ['lats', 'biceps'], ['mid_lower_traps', 'teres_rotator']],
  ['jalon-a-la-espalda-x', 'kg', ['lats'], ['biceps', 'mid_lower_traps', 'teres_rotator', 'posterior_delts']],
  ['remo-inclinado-con-barra', 'kg', ['lats', 'mid_lower_traps'], ['posterior_delts', 'biceps', 'erector_spinae', 'forearm_flexors', 'teres_rotator']],
  ['remo-con-mancuernas-inclinado', 'kg', ['lats', 'mid_lower_traps'], ['posterior_delts', 'biceps', 'teres_rotator'], BOTH],
  ['remo-con-mancuerna-a-una-mano', 'kg', ['lats'], ['mid_lower_traps', 'posterior_delts', 'biceps', 'teres_rotator']],
  ['remo-sentado-en-polea', 'kg', ['lats', 'mid_lower_traps'], ['posterior_delts', 'biceps', 'teres_rotator', 'forearm_flexors']],
  ['remo-en-barra-t', 'kg', ['lats', 'mid_lower_traps'], ['posterior_delts', 'biceps', 'erector_spinae', 'teres_rotator'], PLATES],
  ['pullover-en-polea-alta-inclinado', 'kg', ['lats'], ['triceps', 'pectorals', 'posterior_delts']],
  ['peso-muerto-con-barra', 'kg', ['gluteus_maximus', 'hamstrings', 'erector_spinae'], ['quadriceps', 'adductors', 'forearm_flexors', 'upper_traps']],
  ['espinales', 'kg', ['erector_spinae'], ['gluteus_maximus', 'hamstrings']],
  ['encogimientos-de-hombro-con-barra', 'kg', ['upper_traps'], ['forearm_flexors']],
  // Shoulders
  ['press-militar-con-barra', 'kg', ['anterior_delts', 'lateral_delts'], ['triceps', 'upper_traps']],
  ['press-vertical-con-mancuernas', 'kg', ['anterior_delts', 'lateral_delts'], ['triceps', 'upper_traps'], BOTH],
  ['press-de-hombros-en-maquina', 'kg', ['anterior_delts', 'lateral_delts'], ['triceps']],
  ['elevaciones-laterales-con-mancuerna', 'kg', ['lateral_delts'], ['upper_traps', 'posterior_delts'], BOTH],
  ['elevaciones-laterales-en-polea', 'kg', ['lateral_delts'], ['upper_traps']],
  ['elevaciones-laterales-sentado-inclinado', 'kg', ['lateral_delts', 'posterior_delts'], ['upper_traps', 'mid_lower_traps', 'teres_rotator'], BOTH],
  ['elevaciones-frontales-con-mancuernas', 'kg', ['anterior_delts'], ['lateral_delts', 'pectorals'], BOTH],
  ['flexion-de-hombro-en-banco-inclinado', 'kg', ['anterior_delts'], ['pectorals', 'lateral_delts']],
  ['remo-al-menton-barra-recta-agarre-ancho', 'kg', ['lateral_delts', 'upper_traps'], ['anterior_delts']],
  ['face-pull', 'kg', ['posterior_delts'], ['mid_lower_traps', 'teres_rotator']],
  ['aperturas-invertidas-en-maquina', 'kg', ['posterior_delts'], ['mid_lower_traps', 'teres_rotator']],
  // Arms
  ['curl-con-barra', 'kg', ['biceps'], ['forearm_flexors']],
  ['curl-inclinado-con-mancuernas', 'kg', ['biceps'], ['forearm_flexors', 'forearm_extensors'], BOTH],
  ['curl-martillo-con-mancuernas', 'kg', ['biceps'], ['forearm_extensors', 'forearm_flexors'], BOTH],
  ['curl-en-banco-scott', 'kg', ['biceps'], ['forearm_flexors']],
  ['curl-de-biceps-con-cuerda', 'kg', ['biceps', 'forearm_flexors'], []],
  ['curl-21', 'kg', ['biceps'], ['forearm_flexors']],
  ['curl-invertido-con-mancuernas', 'kg', ['forearm_extensors'], ['forearm_flexors', 'biceps'], BOTH],
  ['extension-de-codo-sobre-cabeza-polea-alta', 'kg', ['triceps'], []],
  ['extension-de-codo-a-una-mano-en-polea-alta', 'kg', ['triceps'], []],
  ['extension-de-triceps-en-polea-con-cuerda', 'kg', ['triceps'], []],
  ['press-frances-con-barra-z', 'kg', ['triceps'], []],
  ['press-de-banca-agarre-cerrado', 'kg', ['triceps', 'pectorals'], ['anterior_delts']],
  ['extension-de-codo-sobre-banco-manos-juntas', 'bw', ['triceps'], ['pectorals', 'anterior_delts'], BODY],
  ['flexores-de-la-mano', 'kg', ['forearm_flexors'], []],
  ['extensores-de-la-mano', 'kg', ['forearm_extensors'], []],
  ['hand-grip', 'kg', ['forearm_flexors'], []],
  ['farmer-s-walk-x', 'kg', ['forearm_flexors', 'upper_traps'], ['abs', 'obliques'], BOTH],
  ['farmer-s-walk-a-una-mano-x', 'kg', ['obliques', 'forearm_flexors'], ['upper_traps', 'gluteus_medius']],
  // Legs
  ['sentadilla-profunda-con-barra', 'kg', ['quadriceps', 'gluteus_maximus', 'adductors'], ['erector_spinae']],
  ['sentadilla-goblet', 'kg', ['quadriceps', 'gluteus_maximus'], ['adductors', 'abs']],
  ['sentadilla-hack-en-maquina', 'kg', ['quadriceps'], ['gluteus_maximus', 'adductors']],
  ['press-de-piernas-45-pies-bajos', 'kg', ['quadriceps'], ['gluteus_maximus', 'adductors', 'calves']],
  ['sentadilla-bulgara-con-mancuernas', 'kg', ['quadriceps', 'gluteus_maximus'], ['adductors', 'hamstrings'], BOTH],
  ['zancadas-con-mancuernas', 'kg', ['quadriceps', 'gluteus_maximus'], ['adductors', 'hamstrings'], BOTH],
  ['subidas-al-cajon-con-mancuernas', 'kg', ['quadriceps', 'gluteus_maximus'], ['hamstrings', 'gluteus_medius'], BOTH],
  ['cuadriceps', 'kg', ['quadriceps'], []],
  ['peso-muerto-rumano-con-barra', 'kg', ['hamstrings', 'gluteus_maximus'], ['erector_spinae', 'adductors', 'forearm_flexors']],
  ['buenos-dias-con-barra', 'kg', ['hamstrings', 'erector_spinae'], ['gluteus_maximus']],
  ['curl-femoral-sentado', 'kg', ['hamstrings'], ['calves']],
  ['isquiotibiales', 'kg', ['hamstrings'], ['calves']],
  ['glute-ham-raise-en-banco-ghd', 'bw', ['hamstrings'], ['calves'], BODY],
  ['hip-thrust-en-maquina', 'kg', ['gluteus_maximus'], ['hamstrings', 'quadriceps']],
  ['hip-thrust-con-barra-apoyado-en-banca-x', 'kg', ['gluteus_maximus'], ['hamstrings', 'quadriceps']],
  ['puente-de-gluteos', 'bw', ['gluteus_maximus'], ['hamstrings'], BODY],
  ['patada-de-gluteo-en-polea', 'kg', ['gluteus_maximus'], ['hamstrings']],
  ['abductores', 'kg', ['gluteus_medius'], []],
  ['aductores-para-adentro', 'kg', ['adductors'], []],
  ['calf-extension', 'kg', ['calves'], []],
  ['elevacion-de-talones-de-pie-en-maquina', 'kg', ['calves'], []],
  ['elevacion-de-talones-sentado-en-maquina', 'kg', ['calves'], []],
  // Core
  ['crunch-abdominal', 'bw', ['abs'], ['obliques'], BODY],
  ['abdominal-crunch-en-banca-con-pesa', 'kg', ['abs', 'hip_flexors'], ['obliques']],
  ['abdominal-crunch-en-maquina-x', 'kg', ['abs'], ['obliques']],
  ['crunch-en-polea-alta-con-cuerda', 'kg', ['abs'], ['obliques']],
  ['ruedita', 'bw', ['abs'], ['obliques', 'lats'], BODY],
  ['plancha-apoyando-codos-x', 'time', ['abs'], ['obliques'], BODY],
  ['plancha-lateral-por-lado', 'time', ['obliques', 'gluteus_medius'], ['abs'], BODY],
  ['elevacion-de-piernas-colgado-rodillas-flexionadas', 'bw', ['abs', 'hip_flexors'], ['obliques', 'forearm_flexors'], BODY],
  ['elevacion-de-piernas-acostado', 'bw', ['abs', 'hip_flexors'], [], BODY],
  ['bicho-muerto', 'bw', ['abs'], ['hip_flexors', 'obliques'], BODY],
  ['giro-ruso', 'bw', ['obliques'], ['abs', 'hip_flexors'], BODY],
  ['pallof-press-en-polea-por-lado', 'kg', ['obliques'], ['abs']],
  ['rotacion-de-tronco-en-polea-por-lado', 'kg', ['obliques'], ['abs']],
  ['de-lado', 'bw', ['obliques'], ['abs'], BODY],
  ['completos', 'bw', ['abs', 'hip_flexors'], ['obliques'], BODY],
  ['completo-con-plantas-enfrentadas-x', 'bw', ['abs'], ['hip_flexors', 'obliques'], BODY],
  ['elevacion-isometrica-de-piernas-flexionadas-x', 'time', ['abs'], ['hip_flexors'], BODY],
  ['repeticiones-laterales-x', 'bw', ['obliques', 'gluteus_medius'], ['abs'], BODY],
  // Other
  ['bolsa', 'time', ['anterior_delts', 'lateral_delts', 'pectorals', 'triceps', 'obliques'], ['lats', 'abs', 'quadriceps', 'calves']],
  // Cardio (it does not count in Volume)
  ['rodaje-facil', 'cardio', RUN.p, RUN.s],
  ['rodaje-intenso', 'cardio', RUN.p, RUN.s],
  ['umbral', 'cardio', RUN.p, RUN.s],
  ['pasadas', 'cardio', RUN.p, RUN.s],
  ['caminata-en-cinta-inclinada', 'cardio', ['gluteus_maximus', 'calves'], ['hamstrings', 'quadriceps']],
  ['bicicleta-fija', 'cardio', ['quadriceps', 'gluteus_maximus'], ['hamstrings', 'calves']],
  ['eliptico', 'cardio', ['quadriceps', 'gluteus_maximus'], ['hamstrings', 'calves']],
];

// The built-ins done on one side at a time: each set is done on both sides, and its reps or
// seconds are for one side. The user can change it, as with the step and the weight note.
export const PER_SIDE = new Set([
  'remo-con-mancuerna-a-una-mano', 'extension-de-codo-a-una-mano-en-polea-alta', 'farmer-s-walk-a-una-mano-x',
  'sentadilla-bulgara-con-mancuernas', 'zancadas-con-mancuernas',
  'plancha-lateral-por-lado', 'pallof-press-en-polea-por-lado', 'rotacion-de-tronco-en-polea-por-lado',
  'de-lado', 'repeticiones-laterales-x',
]);

export const BUILT_INS = ENTRIES.map(([id, kind, p, s, means = '']) => ({
  id, kind, means, step: DEFAULT_STEP[kind], perSide: PER_SIDE.has(id), muscles: { p, s },
}));
const BUILT_IN_BY_ID = new Map(BUILT_INS.map((entry) => [entry.id, entry]));

export const isBuiltIn = (id) => BUILT_IN_BY_ID.has(id);
export const builtInName = (id) => t(`ex.${id}`);

// The exercises that the app shows: every built-in, with the user's own step, weight note and
// side setting when the user saved them, then the user's own exercises. A user record of a
// built-in keeps only `step`, `means`, `perSide`, `sheetNames` and `deleted` here: its stored
// name and muscles are older than the catalog, so they stay only as a name to search by
// (`otherNames`).
export function resolveExercises(records) {
  const recordById = new Map(records.map((record) => [record.id, record]));
  const builtIns = BUILT_INS.map((entry) => {
    const record = recordById.get(entry.id);
    return {
      ...entry,
      name: builtInName(entry.id),
      step: record?.step ?? entry.step,
      means: record?.means ?? entry.means,
      perSide: record?.perSide ?? entry.perSide,
      sheetNames: record?.sheetNames ?? [],
      otherNames: record?.name ? [record.name] : [],
      deleted: record?.deleted ?? false,
      builtIn: true,
    };
  });
  const own = records.filter((record) => !isBuiltIn(record.id)).map((record) => ({ ...record, otherNames: [], builtIn: false }));
  return [...builtIns, ...own];
}

// The record to save after the user changed the step, the weight note or the side setting of a built-in.
export const builtInRecord = (stored, entry, { step, means, perSide }) => ({
  ...(stored ?? { id: entry.id, kind: entry.kind, sheetNames: [], deleted: false }), step, means, perSide,
});

// The names of each built-in in every language, so that "dominadas" still finds "Pull-up" after
// a switch to English. They load the first time a search needs them (loadAllNames).
let namesInAllLanguages = new Map();
export async function loadAllNames() {
  if (namesInAllLanguages.size) return;
  const tables = await allTables();
  namesInAllLanguages = new Map(BUILT_INS.map((entry) => [entry.id, tables.map((table) => table[`ex.${entry.id}`])]));
}

// The names that a search matches: the current name, the names in the sheet, and for a
// built-in its names in the other languages and the name that the user's record had before the catalog.
export const searchNames = (exercise) => [...new Set([exercise.name, ...(exercise.sheetNames ?? []), ...(exercise.otherNames ?? []),
  ...(exercise.builtIn ? namesInAllLanguages.get(exercise.id) ?? [] : [])])];
