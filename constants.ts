import {MusicTrack} from './utils/helper';

export const THEME = {
  sky: '#bfe3ff',
  fog: '#cbe8ff',
  grassBase: '#5d8f44',
  grassLight: '#76ad52',
  grassDark: '#477032',
  stoneLight: '#b9b4a8',
  stoneDark: '#757068',
  bark: '#5c402c',
  waterCore: '#0ea5e9',
  waterGlow: '#67e8f9',
  fireCore: '#f97316',
  fireGlow: '#fde047',
  steamGlow: '#e0f7ff',
  gold: '#f59e0b',
  uiBg: '#111827',
  fontFamily: "'Cinzel', 'Trebuchet MS', Georgia, serif",
} as const;

export const TOTAL_TRIALS = 3;

export const CONFIG = {
  // --- Game ---
  title: {
    value: 'Grimoire Vale',
    type: 'string',
    label: 'Game Title',
    group: 'Game',
  },
  baseCanvasWidth: {
    value: 1280,
    type: 'number',
    label: 'Base Canvas Width',
    group: 'Game',
  },
  baseCanvasHeight: {
    value: 720,
    type: 'number',
    label: 'Base Canvas Height',
    group: 'Game',
  },

  // --- Camera ---
  fov: {
    value: 56,
    type: 'number',
    label: 'Field of View',
    group: 'Camera',
    min: 35,
    max: 90,
    step: 1,
  },
  cameraX: {
    value: 0,
    type: 'number',
    label: 'Camera Offset X',
    group: 'Camera',
  },
  cameraY: {
    value: 7.2,
    type: 'number',
    label: 'Camera Height Y',
    group: 'Camera',
    min: 4,
    max: 16,
    step: 0.2,
  },
  cameraZ: {
    value: 12.2,
    type: 'number',
    label: 'Camera Distance Z',
    group: 'Camera',
    min: 6,
    max: 24,
    step: 0.2,
  },

  // --- Visuals ---
  backgroundColor: {
    value: '#cbe8ff',
    type: 'color',
    label: 'Sky / Horizon Color',
    group: 'Visuals',
  },
  primaryColor: {
    value: '#0ea5e9',
    type: 'color',
    label: 'Primary Magic Color',
    group: 'Visuals',
  },
  fontFamily: {
    value: "'Cinzel', Georgia, serif",
    type: 'string',
    label: 'Font Family',
    group: 'Visuals',
  },
  ambientColor: {
    value: '#d8eaff',
    type: 'color',
    label: 'Ambient Light Color',
    group: 'Visuals',
  },
  ambientIntensity: {
    value: 1.5,
    type: 'number',
    label: 'Ambient Intensity',
    group: 'Visuals',
    min: 0.5,
    max: 3.5,
    step: 0.1,
  },
  sunColor: {
    value: '#fff7e2',
    type: 'color',
    label: 'Sun Color',
    group: 'Visuals',
  },
  sunIntensity: {
    value: 3.4,
    type: 'number',
    label: 'Sun Intensity',
    group: 'Visuals',
    min: 1.0,
    max: 8.0,
    step: 0.1,
  },
  hemiSkyColor: {
    value: '#7cc4fa',
    type: 'color',
    label: 'Hemisphere Sky Color',
    group: 'Visuals',
  },
  hemiGroundColor: {
    value: '#4e7a37',
    type: 'color',
    label: 'Hemisphere Ground Color',
    group: 'Visuals',
  },
  hemiIntensity: {
    value: 1.15,
    type: 'number',
    label: 'Hemisphere Intensity',
    group: 'Visuals',
    min: 0.2,
    max: 3.0,
    step: 0.05,
  },

  // --- Physics & World ---
  gravity: {
    value: -18,
    type: 'number',
    label: 'Gravity',
    group: 'Physics',
    min: -30,
    max: -5,
    step: 0.5,
  },
  worldHalfSize: {
    value: 44,
    type: 'number',
    label: 'Valley Play Half-Size',
    group: 'World',
    min: 24,
    max: 60,
    step: 2,
  },

  // --- Rules & Combat ---
  maxHealth: {
    value: 120,
    type: 'number',
    label: 'Player Max Health',
    group: 'Rules',
    min: 60,
    max: 240,
    step: 10,
  },
  maxMana: {
    value: 100,
    type: 'number',
    label: 'Player Max Mana',
    group: 'Rules',
    min: 60,
    max: 200,
    step: 10,
  },
  manaRegenRate: {
    value: 16,
    type: 'number',
    label: 'Mana Regen / Sec',
    group: 'Rules',
    min: 5,
    max: 40,
    step: 1,
  },
  playerSpeed: {
    value: 8.2,
    type: 'number',
    label: 'Mage Move Speed',
    group: 'Rules',
    min: 4,
    max: 14,
    step: 0.2,
  },
  dashSpeed: {
    value: 20,
    type: 'number',
    label: 'Arcane Dash Speed',
    group: 'Rules',
    min: 12,
    max: 32,
    step: 1,
  },
  dashDuration: {
    value: 0.22,
    type: 'number',
    label: 'Dash Duration (s)',
    group: 'Rules',
    min: 0.1,
    max: 0.5,
    step: 0.02,
  },
  dashCooldown: {
    value: 1.0,
    type: 'number',
    label: 'Dash Cooldown (s)',
    group: 'Rules',
    min: 0.4,
    max: 3.0,
    step: 0.1,
  },
  fireCooldown: {
    value: 0.42,
    type: 'number',
    label: 'Fire Bolt Cooldown (s)',
    group: 'Rules',
    min: 0.15,
    max: 1.5,
    step: 0.05,
  },
  fireManaCost: {
    value: 10,
    type: 'number',
    label: 'Fire Bolt Mana Cost',
    group: 'Rules',
    min: 0,
    max: 30,
    step: 1,
  },
  fireDamage: {
    value: 24,
    type: 'number',
    label: 'Fire Bolt Damage',
    group: 'Rules',
    min: 10,
    max: 60,
    step: 2,
  },
  fireBoltSpeed: {
    value: 28,
    type: 'number',
    label: 'Fire Bolt Speed',
    group: 'Rules',
    min: 14,
    max: 45,
    step: 1,
  },
  waterCooldown: {
    value: 2.2,
    type: 'number',
    label: 'Water Surge Cooldown (s)',
    group: 'Rules',
    min: 0.8,
    max: 5.0,
    step: 0.1,
  },
  waterManaCost: {
    value: 24,
    type: 'number',
    label: 'Water Surge Mana Cost',
    group: 'Rules',
    min: 0,
    max: 50,
    step: 2,
  },
  waterSmashDamage: {
    value: 52,
    type: 'number',
    label: 'Water Smash Damage',
    group: 'Rules',
    min: 20,
    max: 100,
    step: 4,
  },
  waterOrbitDamage: {
    value: 8,
    type: 'number',
    label: 'Water Orbit Tick Damage',
    group: 'Rules',
    min: 2,
    max: 24,
    step: 1,
  },
  steamBonusDamage: {
    value: 34,
    type: 'number',
    label: 'Steam Combo Bonus Damage',
    group: 'Rules',
    min: 10,
    max: 80,
    step: 2,
  },
  waterDuration: {
    value: 1.55,
    type: 'number',
    label: 'Water Surge Duration (s)',
    group: 'Rules',
    min: 1.0,
    max: 2.6,
    step: 0.05,
  },
  spellRange: {
    value: 26,
    type: 'number',
    label: 'Auto-Target Spell Range',
    group: 'Rules',
    min: 12,
    max: 42,
    step: 1,
  },

  // --- Controls ---
  touchDeadZone: {
    value: 0.15,
    type: 'number',
    label: 'Touch Stick Dead Zone',
    group: 'CONTROLS',
    min: 0.05,
    max: 0.35,
    step: 0.01,
  },
  touchSteerExpo: {
    value: 1.5,
    type: 'number',
    label: 'Touch Stick Response Expo',
    group: 'CONTROLS',
    min: 1.0,
    max: 2.5,
    step: 0.1,
  },
  stickRadiusPx: {
    value: 56,
    type: 'number',
    label: 'Touch Stick Radius (px)',
    group: 'CONTROLS',
    min: 40,
    max: 72,
    step: 2,
  },
  steerRate: {
    value: 14,
    type: 'number',
    label: 'Input Smooth Rate',
    group: 'CONTROLS',
    min: 6,
    max: 24,
    step: 1,
  },
  steerReturnRate: {
    value: 18,
    type: 'number',
    label: 'Input Return Rate',
    group: 'CONTROLS',
    min: 8,
    max: 28,
    step: 1,
  },
  orbitSpeed: {
    value: 1.8,
    type: 'number',
    label: 'Camera Orbit Speed',
    group: 'CONTROLS',
    min: 0.8,
    max: 3.5,
    step: 0.1,
  },

  // --- System ---
  targetFPS: {
    value: 60,
    type: 'number',
    label: 'Target FPS',
    group: 'System',
  },
  stepMs: {
    value: 1000 / 60,
    type: 'number',
    label: 'Step MS',
    group: 'System',
  },
  maxSubSteps: {
    value: 5,
    type: 'number',
    label: 'Max Sub Steps',
    group: 'System',
  },

  // --- Audio ---
  defaultMusicVolume: {
    value: 0.18,
    type: 'number',
    label: 'Default Music Volume',
    group: 'Audio',
    min: 0,
    max: 1,
    step: 0.05,
  },
  defaultSfxVolume: {
    value: 0.65,
    type: 'number',
    label: 'Default SFX Volume',
    group: 'Audio',
    min: 0,
    max: 1,
    step: 0.05,
  },
  backgroundMusicUrl: {
    value: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/heroes_journey.mp3',
    type: 'string',
    label: 'Background Music URL',
    group: 'Audio',
  },
};

const {playgroundConfig} = globalThis as {
  playgroundConfig?: Record<string, unknown>;
};
if (playgroundConfig) {
  for (const [key, value] of Object.entries(playgroundConfig)) {
    if (key in CONFIG) {
      Object.assign(CONFIG[key as keyof typeof CONFIG], {value});
    }
  }
}

export type ConfigKey = keyof typeof CONFIG;

export function getConfig<K extends ConfigKey>(key: K): (typeof CONFIG)[K]['value'] {
  return CONFIG[key].value;
}

export const PRESETS = {};

export const AVAILABLE_MUSIC_TRACKS: readonly MusicTrack[] = [
  {
    name: 'heroes_journey',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/heroes_journey.mp3',
    description: 'Uplifting orchestral adventure with horns, flute and harp.',
  },
  {
    name: 'verdant_bloom',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/verdant_bloom.mp3',
    description: 'Calm nature-inspired fantasy valley theme.',
  },
  {
    name: 'titan_clash',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/titan_clash.mp3',
    description: 'Epic orchestral battle music for guardian trials.',
  },
];
