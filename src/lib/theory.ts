export type ScaleMode = 'major' | 'minor';

export type HarmonicFunction = 'T' | 'SD' | 'D' | 'borrowed';

export type Degree = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type HarmonicNodeKind = 'diatonic' | 'borrowed' | 'secondary';

export interface ChordScaleSpec {
  name: string;
  intervals: number[];
  chordToneOffsets: number[];
  avoidOffsets: number[];
  availableTensions: string[];
  avoidLabels: string[];
}

export interface DiatonicChord {
  degree: Degree;
  roman: string;
  symbol: string;
  seventhSymbol: string;
  rootMidi: number;
  rootPc: number;
  function: HarmonicFunction;
  tension: number;
  resolveTargets: Degree[];
  voicingMidi: number[];
  seventhVoicingMidi: number[];
  scale: ChordScaleSpec;
}

export interface HarmonicNodeSpec {
  id: string;
  kind: HarmonicNodeKind;
  degree?: Degree;
  roman: string;
  symbol: string;
  seventhSymbol: string;
  rootMidi: number;
  rootPc: number;
  function: HarmonicFunction;
  tension: number;
  resolveTargetId: string;
  voicingMidi: number[];
  seventhVoicingMidi: number[];
  scale: ChordScaleSpec;
}

export interface ProgressionPreset {
  id: string;
  name: string;
  subtitle: string;
  mode: ScaleMode;
  degrees: Degree[];
  nodeIds?: string[];
}

export interface KeyThemeColor {
  cofIndex: number;
  hue: number;
  hex: string;
  rgb: string;
  rgbTuple: [number, number, number];
}

export const NOTE_NAMES_SHARP = [
  'C', 'C#', 'D', 'D#', 'E', 'F',
  'F#', 'G', 'G#', 'A', 'A#', 'B',
] as const;

export const KEY_OPTIONS: Array<{ pc: number; label: string }> = [
  { pc: 0, label: 'C' },
  { pc: 1, label: 'C# / Db' },
  { pc: 2, label: 'D' },
  { pc: 3, label: 'Eb / D#' },
  { pc: 4, label: 'E' },
  { pc: 5, label: 'F' },
  { pc: 6, label: 'F# / Gb' },
  { pc: 7, label: 'G' },
  { pc: 8, label: 'Ab / G#' },
  { pc: 9, label: 'A' },
  { pc: 10, label: 'Bb / A#' },
  { pc: 11, label: 'B' },
];

export const KEY_COLORS: Record<number, KeyThemeColor> = {
  0:  { cofIndex: 0,  hue: 145, hex: '#22c55e', rgb: '34, 197, 94',   rgbTuple: [34, 197, 94] },
  7:  { cofIndex: 1,  hue: 168, hex: '#14b8a6', rgb: '20, 184, 166',  rgbTuple: [20, 184, 166] },
  2:  { cofIndex: 2,  hue: 192, hex: '#06b6d4', rgb: '6, 182, 212',   rgbTuple: [6, 182, 212] },
  9:  { cofIndex: 3,  hue: 217, hex: '#3b82f6', rgb: '59, 130, 246',  rgbTuple: [59, 130, 246] },
  4:  { cofIndex: 4,  hue: 242, hex: '#6366f1', rgb: '99, 102, 241',  rgbTuple: [99, 102, 241] },
  11: { cofIndex: 5,  hue: 262, hex: '#8b5cf6', rgb: '139, 92, 246',  rgbTuple: [139, 92, 246] },
  6:  { cofIndex: 6,  hue: 278, hex: '#a855f7', rgb: '168, 85, 247',  rgbTuple: [168, 85, 247] },
  1:  { cofIndex: 7,  hue: 302, hex: '#d946ef', rgb: '217, 70, 239',  rgbTuple: [217, 70, 239] },
  8:  { cofIndex: 8,  hue: 345, hex: '#f43f5e', rgb: '244, 63, 94',   rgbTuple: [244, 63, 94] },
  3:  { cofIndex: 9,  hue: 28,  hex: '#f97316', rgb: '249, 115, 22',  rgbTuple: [249, 115, 22] },
  10: { cofIndex: 10, hue: 52,  hex: '#eab308', rgb: '234, 179, 8',   rgbTuple: [234, 179, 8] },
  5:  { cofIndex: 11, hue: 98,  hex: '#84cc16', rgb: '132, 204, 22',  rgbTuple: [132, 204, 22] },
};

export function getKeyColor(keyPc: number): KeyThemeColor {
  const normalized = ((keyPc % 12) + 12) % 12;
  return KEY_COLORS[normalized];
}

export function blendKeyColors(
  prevKeyPc: number,
  nextKeyPc: number,
  t: number
): [number, number, number] {
  const clamped = Math.max(0, Math.min(1, t));
  const [ar, ag, ab] = getKeyColor(prevKeyPc).rgbTuple;
  const [br, bg, bb] = getKeyColor(nextKeyPc).rgbTuple;
  return [
    Math.round(ar + (br - ar) * clamped),
    Math.round(ag + (bg - ag) * clamped),
    Math.round(ab + (bb - ab) * clamped),
  ];
}

const MAJOR_SCALE_STEPS = [0, 2, 4, 5, 7, 9, 11] as const;
const NATURAL_MINOR_STEPS = [0, 2, 3, 5, 7, 8, 10] as const;

const MAJOR_DEGREE_META: Record<
  Degree,
  {
    roman: string;
    quality: string;
    seventhQuality: string;
    fn: HarmonicFunction;
    tension: number;
    resolveTargets: Degree[];
    chordOffsets: number[];
    seventhOffsets: number[];
    scale: ChordScaleSpec;
  }
> = {
  1: {
    roman: 'I',
    quality: '',
    seventhQuality: 'maj7',
    fn: 'T',
    tension: 0.12,
    resolveTargets: [4, 6, 5],
    chordOffsets: [0, 4, 7],
    seventhOffsets: [0, 4, 7, 11],
    scale: {
      name: 'Ionian (Major)',
      intervals: [0, 2, 4, 5, 7, 9, 11],
      chordToneOffsets: [0, 4, 7, 11],
      avoidOffsets: [5],
      availableTensions: ['9', '6/13'],
      avoidLabels: ['11 (4th)'],
    },
  },
  2: {
    roman: 'ii',
    quality: 'm',
    seventhQuality: 'm7',
    fn: 'SD',
    tension: 0.45,
    resolveTargets: [5, 7],
    chordOffsets: [0, 3, 7],
    seventhOffsets: [0, 3, 7, 10],
    scale: {
      name: 'Dorian',
      intervals: [0, 2, 3, 5, 7, 9, 10],
      chordToneOffsets: [0, 3, 7, 10],
      avoidOffsets: [],
      availableTensions: ['9', '11', '13'],
      avoidLabels: [],
    },
  },
  3: {
    roman: 'iii',
    quality: 'm',
    seventhQuality: 'm7',
    fn: 'T',
    tension: 0.32,
    resolveTargets: [6, 4],
    chordOffsets: [0, 3, 7],
    seventhOffsets: [0, 3, 7, 10],
    scale: {
      name: 'Phrygian',
      intervals: [0, 1, 3, 5, 7, 8, 10],
      chordToneOffsets: [0, 3, 7, 10],
      avoidOffsets: [1, 8],
      availableTensions: ['11'],
      avoidLabels: ['b9', 'b13'],
    },
  },
  4: {
    roman: 'IV',
    quality: '',
    seventhQuality: 'maj7',
    fn: 'SD',
    tension: 0.38,
    resolveTargets: [5, 1, 2],
    chordOffsets: [0, 4, 7],
    seventhOffsets: [0, 4, 7, 11],
    scale: {
      name: 'Lydian',
      intervals: [0, 2, 4, 6, 7, 9, 11],
      chordToneOffsets: [0, 4, 7, 11],
      avoidOffsets: [],
      availableTensions: ['9', '#11', '13'],
      avoidLabels: [],
    },
  },
  5: {
    roman: 'V',
    quality: '',
    seventhQuality: '7',
    fn: 'D',
    tension: 0.82,
    resolveTargets: [1, 6],
    chordOffsets: [0, 4, 7],
    seventhOffsets: [0, 4, 7, 10],
    scale: {
      name: 'Mixolydian',
      intervals: [0, 2, 4, 5, 7, 9, 10],
      chordToneOffsets: [0, 4, 7, 10],
      avoidOffsets: [5],
      availableTensions: ['9', '13'],
      avoidLabels: ['11 (4th)'],
    },
  },
  6: {
    roman: 'vi',
    quality: 'm',
    seventhQuality: 'm7',
    fn: 'T',
    tension: 0.28,
    resolveTargets: [2, 4, 5],
    chordOffsets: [0, 3, 7],
    seventhOffsets: [0, 3, 7, 10],
    scale: {
      name: 'Aeolian (Natural Minor)',
      intervals: [0, 2, 3, 5, 7, 8, 10],
      chordToneOffsets: [0, 3, 7, 10],
      avoidOffsets: [8],
      availableTensions: ['9', '11'],
      avoidLabels: ['b13'],
    },
  },
  7: {
    roman: 'vii°',
    quality: 'dim',
    seventhQuality: 'm7b5',
    fn: 'D',
    tension: 0.94,
    resolveTargets: [1, 3],
    chordOffsets: [0, 3, 6],
    seventhOffsets: [0, 3, 6, 10],
    scale: {
      name: 'Locrian',
      intervals: [0, 1, 3, 5, 6, 8, 10],
      chordToneOffsets: [0, 3, 6, 10],
      avoidOffsets: [1],
      availableTensions: ['11', 'b13'],
      avoidLabels: ['b9'],
    },
  },
};

const MINOR_DEGREE_META: Record<
  Degree,
  {
    roman: string;
    quality: string;
    seventhQuality: string;
    fn: HarmonicFunction;
    tension: number;
    resolveTargets: Degree[];
    chordOffsets: number[];
    seventhOffsets: number[];
    scale: ChordScaleSpec;
  }
> = {
  1: {
    roman: 'i',
    quality: 'm',
    seventhQuality: 'm7',
    fn: 'T',
    tension: 0.18,
    resolveTargets: [4, 6, 7],
    chordOffsets: [0, 3, 7],
    seventhOffsets: [0, 3, 7, 10],
    scale: {
      name: 'Aeolian (Natural Minor)',
      intervals: [0, 2, 3, 5, 7, 8, 10],
      chordToneOffsets: [0, 3, 7, 10],
      avoidOffsets: [8],
      availableTensions: ['9', '11'],
      avoidLabels: ['b13'],
    },
  },
  2: {
    roman: 'ii°',
    quality: 'dim',
    seventhQuality: 'm7b5',
    fn: 'SD',
    tension: 0.78,
    resolveTargets: [5, 1],
    chordOffsets: [0, 3, 6],
    seventhOffsets: [0, 3, 6, 10],
    scale: {
      name: 'Locrian',
      intervals: [0, 1, 3, 5, 6, 8, 10],
      chordToneOffsets: [0, 3, 6, 10],
      avoidOffsets: [1],
      availableTensions: ['11', 'b13'],
      avoidLabels: ['b9'],
    },
  },
  3: {
    roman: '♭III',
    quality: '',
    seventhQuality: 'maj7',
    fn: 'T',
    tension: 0.3,
    resolveTargets: [6, 4],
    chordOffsets: [0, 4, 7],
    seventhOffsets: [0, 4, 7, 11],
    scale: {
      name: 'Ionian (Major)',
      intervals: [0, 2, 4, 5, 7, 9, 11],
      chordToneOffsets: [0, 4, 7, 11],
      avoidOffsets: [5],
      availableTensions: ['9', '13'],
      avoidLabels: ['11 (4th)'],
    },
  },
  4: {
    roman: 'iv',
    quality: 'm',
    seventhQuality: 'm7',
    fn: 'SD',
    tension: 0.48,
    resolveTargets: [5, 1, 7],
    chordOffsets: [0, 3, 7],
    seventhOffsets: [0, 3, 7, 10],
    scale: {
      name: 'Dorian',
      intervals: [0, 2, 3, 5, 7, 9, 10],
      chordToneOffsets: [0, 3, 7, 10],
      avoidOffsets: [],
      availableTensions: ['9', '11', '13'],
      avoidLabels: [],
    },
  },
  5: {
    roman: 'v',
    quality: 'm',
    seventhQuality: 'm7',
    fn: 'D',
    tension: 0.65,
    resolveTargets: [1, 6],
    chordOffsets: [0, 3, 7],
    seventhOffsets: [0, 3, 7, 10],
    scale: {
      name: 'Phrygian',
      intervals: [0, 1, 3, 5, 7, 8, 10],
      chordToneOffsets: [0, 3, 7, 10],
      avoidOffsets: [1, 8],
      availableTensions: ['11'],
      avoidLabels: ['b9', 'b13'],
    },
  },
  6: {
    roman: '♭VI',
    quality: '',
    seventhQuality: 'maj7',
    fn: 'SD',
    tension: 0.42,
    resolveTargets: [7, 2, 1],
    chordOffsets: [0, 4, 7],
    seventhOffsets: [0, 4, 7, 11],
    scale: {
      name: 'Lydian',
      intervals: [0, 2, 4, 6, 7, 9, 11],
      chordToneOffsets: [0, 4, 7, 11],
      avoidOffsets: [],
      availableTensions: ['9', '#11', '13'],
      avoidLabels: [],
    },
  },
  7: {
    roman: '♭VII',
    quality: '',
    seventhQuality: '7',
    fn: 'D',
    tension: 0.68,
    resolveTargets: [3, 1],
    chordOffsets: [0, 4, 7],
    seventhOffsets: [0, 4, 7, 10],
    scale: {
      name: 'Mixolydian',
      intervals: [0, 2, 4, 5, 7, 9, 10],
      chordToneOffsets: [0, 4, 7, 10],
      avoidOffsets: [5],
      availableTensions: ['9', '13'],
      avoidLabels: ['11 (4th)'],
    },
  },
};

export const PROGRESSION_PRESETS: ProgressionPreset[] = [
  {
    id: 'royal-road',
    name: '王道進行',
    subtitle: 'IV → V → iii → vi（浮遊と解決）',
    mode: 'major',
    degrees: [4, 5, 3, 6],
  },
  {
    id: 'maru-sa',
    name: '丸サ進行',
    subtitle: 'IV → V → vi → I（循環する推進力）',
    mode: 'major',
    degrees: [4, 5, 6, 1],
  },
  {
    id: 'komuro',
    name: '小室進行',
    subtitle: 'vi → IV → V → I（疾走感のある切なさ）',
    mode: 'major',
    degrees: [6, 4, 5, 1],
  },
  {
    id: 'just-the-two',
    name: 'Just The Two of Us 進行',
    subtitle: 'IV → iii → vi → I（滑らかなネオソウル循環）',
    mode: 'major',
    degrees: [4, 3, 6, 1],
  },
  {
    id: 'doo-wop',
    name: '50s / ドゥーワップ',
    subtitle: 'I → vi → IV → V（素朴な揺れ）',
    mode: 'major',
    degrees: [1, 6, 4, 5],
  },
  {
    id: 'canon',
    name: 'カノン進行',
    subtitle: 'I → V → vi → iii → IV → I → IV → V',
    mode: 'major',
    degrees: [1, 5, 6, 3, 4, 1, 4, 5],
  },
  {
    id: 'ii-v-i',
    name: 'Jazz II-V-I',
    subtitle: 'ii → V → I → vi（SD→D→Tの王道）',
    mode: 'major',
    degrees: [2, 5, 1, 6],
  },
  {
    id: 'borrowed-cadence',
    name: '借用＋二次D軌道',
    subtitle: 'IV → iv → I → V7/vi → vi（影とすり抜け）',
    mode: 'major',
    degrees: [4, 4, 1, 5, 6],
    nodeIds: ['d-4', 'b-4', 'd-1', 's-v-vi', 'd-6'],
  },
  {
    id: 'minor-descent',
    name: 'マイナー循環',
    subtitle: 'i → ♭VI → ♭III → ♭VII（重厚なドラマ）',
    mode: 'minor',
    degrees: [1, 6, 3, 7],
  },
  {
    id: 'andalusian',
    name: 'アンダルシア風下降',
    subtitle: 'i → ♭VII → ♭VI → v（階段状の緊張）',
    mode: 'minor',
    degrees: [1, 7, 6, 5],
  },
];

export function noteNameFromPc(pc: number): string {
  const normalized = ((pc % 12) + 12) % 12;
  return NOTE_NAMES_SHARP[normalized];
}

export function buildDiatonicChords(
  keyPc: number,
  mode: ScaleMode,
  baseOctave = 4
): DiatonicChord[] {
  const steps = mode === 'major' ? MAJOR_SCALE_STEPS : NATURAL_MINOR_STEPS;
  const metaMap = mode === 'major' ? MAJOR_DEGREE_META : MINOR_DEGREE_META;

  return steps.map((step, idx) => {
    const degree = (idx + 1) as Degree;
    const meta = metaMap[degree];
    const rootPc = (keyPc + step) % 12;
    const rootMidi = baseOctave * 12 + rootPc;
    const rootName = noteNameFromPc(rootPc);

    return {
      degree,
      roman: meta.roman,
      symbol: `${rootName}${meta.quality}`,
      seventhSymbol: `${rootName}${meta.seventhQuality}`,
      rootMidi,
      rootPc,
      function: meta.fn,
      tension: meta.tension,
      resolveTargets: meta.resolveTargets,
      voicingMidi: meta.chordOffsets.map((o) => rootMidi + o),
      seventhVoicingMidi: meta.seventhOffsets.map((o) => rootMidi + o),
      scale: meta.scale,
    };
  });
}

export function buildGravityNodes(
  keyPc: number,
  mode: ScaleMode,
  baseOctave = 4
): HarmonicNodeSpec[] {
  const diatonic = buildDiatonicChords(keyPc, mode, baseOctave);
  const oppositeMode: ScaleMode = mode === 'major' ? 'minor' : 'major';
  const opposite = buildDiatonicChords(keyPc, oppositeMode, baseOctave);

  const diatonicNodes: HarmonicNodeSpec[] = diatonic.map((c) => ({
    id: `d-${c.degree}`,
    kind: 'diatonic',
    degree: c.degree,
    roman: c.roman,
    symbol: c.symbol,
    seventhSymbol: c.seventhSymbol,
    rootMidi: c.rootMidi,
    rootPc: c.rootPc,
    function: c.function,
    tension: c.tension,
    resolveTargetId: `d-${c.resolveTargets[0] ?? 1}`,
    voicingMidi: c.voicingMidi,
    seventhVoicingMidi: c.seventhVoicingMidi,
    scale: c.scale,
  }));

  const borrowedDegrees: Degree[] = mode === 'major' ? [3, 4, 6, 7] : [1, 4, 5, 6];
  const borrowedNodes: HarmonicNodeSpec[] = borrowedDegrees.map((deg) => {
    const src = opposite.find((c) => c.degree === deg) ?? opposite[0];
    return {
      id: `b-${deg}`,
      kind: 'borrowed',
      degree: deg,
      roman: src.roman,
      symbol: src.symbol,
      seventhSymbol: src.seventhSymbol,
      rootMidi: src.rootMidi,
      rootPc: src.rootPc,
      function: 'borrowed',
      tension: Math.min(0.88, src.tension + 0.14),
      resolveTargetId: 'd-1',
      voicingMidi: src.voicingMidi,
      seventhVoicingMidi: src.seventhVoicingMidi,
      scale: src.scale,
    };
  });

  const secondarySpecs: Array<{
    id: string;
    roman: string;
    targetDegree: Degree;
    targetId: string;
    offsetFromKey: number;
  }> = [
    { id: 's-v-vi', roman: 'V7/vi', targetDegree: 6, targetId: 'd-6', offsetFromKey: 4 },
    { id: 's-v-ii', roman: 'V7/ii', targetDegree: 2, targetId: 'd-2', offsetFromKey: 9 },
  ];

  const secondaryNodes: HarmonicNodeSpec[] = secondarySpecs.map((spec) => {
    const rootPc = (keyPc + spec.offsetFromKey) % 12;
    const rootMidi = baseOctave * 12 + rootPc;
    const rootName = noteNameFromPc(rootPc);
    const voicingMidi = [rootMidi, rootMidi + 4, rootMidi + 7];
    const seventhVoicingMidi = [rootMidi, rootMidi + 4, rootMidi + 7, rootMidi + 10];

    return {
      id: spec.id,
      kind: 'secondary',
      degree: spec.targetDegree,
      roman: spec.roman,
      symbol: `${rootName}7`,
      seventhSymbol: `${rootName}7`,
      rootMidi,
      rootPc,
      function: 'D',
      tension: 0.88,
      resolveTargetId: spec.targetId,
      voicingMidi,
      seventhVoicingMidi,
      scale: {
        name: 'Mixolydian / Altered Hint',
        intervals: [0, 2, 4, 5, 7, 9, 10],
        chordToneOffsets: [0, 4, 7, 10],
        avoidOffsets: [5],
        availableTensions: ['b9', '#9', '13'],
        avoidLabels: ['11 (natural)'],
      },
    };
  });

  return [...diatonicNodes, ...borrowedNodes, ...secondaryNodes];
}

export function getChordScaleNotes(
  chord: Pick<DiatonicChord, 'rootPc' | 'scale'>,
  includeAvoid = true
): Array<{ pc: number; name: string; role: 'chord' | 'tension' | 'avoid' }> {
  const chordSet = new Set(chord.scale.chordToneOffsets.map((o) => (chord.rootPc + o) % 12));
  const avoidSet = new Set(chord.scale.avoidOffsets.map((o) => (chord.rootPc + o) % 12));

  return chord.scale.intervals
    .map((offset) => {
      const pc = (chord.rootPc + offset) % 12;
      const isAvoid = avoidSet.has(pc);
      const isChordTone = chordSet.has(pc);
      const role: 'chord' | 'tension' | 'avoid' = isAvoid
        ? 'avoid'
        : isChordTone
          ? 'chord'
          : 'tension';
      return { pc, name: noteNameFromPc(pc), role };
    })
    .filter((n) => includeAvoid || n.role !== 'avoid');
}

export function computeVoiceLeadingCost(prevMidi: number[], nextMidi: number[]): {
  sharedCount: number;
  totalSemitoneMove: number;
} {
  const prevSet = new Set(prevMidi.map((m) => ((m % 12) + 12) % 12));
  const nextSet = new Set(nextMidi.map((m) => ((m % 12) + 12) % 12));

  let sharedCount = 0;
  for (const pc of prevSet) {
    if (nextSet.has(pc)) sharedCount += 1;
  }

  const len = Math.min(prevMidi.length, nextMidi.length);
  let totalSemitoneMove = 0;
  for (let i = 0; i < len; i += 1) {
    totalSemitoneMove += Math.abs(nextMidi[i] - prevMidi[i]);
  }

  return { sharedCount, totalSemitoneMove };
}