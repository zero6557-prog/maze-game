// The eight depths of the Labyrinth. Each level is a fresh seeded maze,
// bigger than the last, with more locked gates, faster sentries and a
// shorter lantern radius: the difficulty comes from the route itself,
// not from a bigger number on the same maze.

export const KEY_COLORS = [
  { id: 'amber', name: 'Amber', main: '#ffb02e', dark: '#8a5410', glow: 'rgba(255,176,46,0.55)' },
  { id: 'violet', name: 'Violet', main: '#b78bff', dark: '#5b3596', glow: 'rgba(183,139,255,0.55)' },
  { id: 'cyan', name: 'Cyan', main: '#39d5e8', dark: '#146b7a', glow: 'rgba(57,213,232,0.55)' },
];

export const LEVELS = [
  {
    name: 'The Verdigris Gate', cols: 13, rows: 9, doors: 1, sentries: 1,
    sentrySpeed: 3.2, vision: 4.6, par: 50, braid: 0.10,
    theme: { bg: '#06151a', floorA: '#12333a', floorB: '#0e2a31', wall: '#1d5a5e', wallTop: '#3fa08f', accent: '#ffd166' },
  },
  {
    name: 'The Ember Archive', cols: 15, rows: 11, doors: 1, sentries: 2,
    sentrySpeed: 3.4, vision: 4.4, par: 45, braid: 0.11,
    theme: { bg: '#170c08', floorA: '#38200f', floorB: '#2d190c', wall: '#6e3a1c', wallTop: '#c47a3a', accent: '#ffb02e' },
  },
  {
    name: 'The Violet Conservatory', cols: 17, rows: 11, doors: 2, sentries: 2,
    sentrySpeed: 3.6, vision: 4.2, par: 55, braid: 0.12,
    theme: { bg: '#100a22', floorA: '#271a4a', floorB: '#20153e', wall: '#4b2f86', wallTop: '#8a63d8', accent: '#ffd166' },
  },
  {
    name: 'The Frost Reliquary', cols: 19, rows: 13, doors: 2, sentries: 3,
    sentrySpeed: 3.8, vision: 4.1, par: 65, braid: 0.12,
    theme: { bg: '#071423', floorA: '#16324d', floorB: '#12293f', wall: '#2c5a86', wallTop: '#6fb3dd', accent: '#ffe9a8' },
  },
  {
    name: 'The Sunken Observatory', cols: 21, rows: 13, doors: 2, sentries: 3,
    sentrySpeed: 4.0, vision: 3.9, par: 80, braid: 0.13,
    theme: { bg: '#04161c', floorA: '#0f3644', floorB: '#0c2c38', wall: '#1c6474', wallTop: '#3fb6c4', accent: '#ffd166' },
  },
  {
    name: 'The Crimson Vaults', cols: 23, rows: 15, doors: 3, sentries: 4,
    sentrySpeed: 4.2, vision: 3.7, par: 85, braid: 0.13,
    theme: { bg: '#1a070d', floorA: '#3d1220', floorB: '#320e1a', wall: '#7c2438', wallTop: '#c44a63', accent: '#ffcf87' },
  },
  {
    name: 'The Abyssal Library', cols: 25, rows: 15, doors: 3, sentries: 4,
    sentrySpeed: 4.4, vision: 3.5, par: 130, braid: 0.14,
    theme: { bg: '#070a1e', floorA: '#1a2150', floorB: '#151b42', wall: '#323d8f', wallTop: '#6674e0', accent: '#ffd166' },
  },
  {
    name: 'Heart of the Labyrinth', cols: 27, rows: 17, doors: 3, sentries: 5,
    sentrySpeed: 4.6, vision: 3.4, par: 140, braid: 0.14,
    theme: { bg: '#12081c', floorA: '#2c1547', floorB: '#241138', wall: '#5a2b8f', wallTop: '#a06ae0', accent: '#ffe066' },
  },
];

export function levelConfig(index) {
  return LEVELS[Math.max(0, Math.min(LEVELS.length - 1, index))];
}
