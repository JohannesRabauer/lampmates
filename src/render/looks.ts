type RGB = [number, number, number];
export interface Look { c: number; h: number; e: number; x: number }
/** Four steps from dark to light, an accent, the colour of its light, and the bar in the HUD. */
export interface Palette { ramp: RGB[]; rain?: number; main: RGB; light: RGB; css: string }
export const CLASSIC: Palette[] = [
  { ramp: [[0.78, 0.03, 0.3], [1, 0.17, 0.12], [1, 0.5, 0.06], [1, 0.84, 0.3], [1, 0.22, 0.62]], main: [1, 0.42, 0.22], light: [1.25, 0.46, 0.2], css: '#ff3f7f, #ff7a2f, #ffd35a' },
  { ramp: [[0.2, 0.06, 0.8], [0.46, 0.12, 1], [0.06, 0.46, 1], [0.12, 0.95, 0.82], [0.86, 0.26, 1]], main: [0.42, 0.45, 1], light: [0.42, 0.42, 1.35], css: '#5a35ff, #3f8bff, #3fe8d0' },
];
export const PALETTES: Palette[] = [
  { ramp: [[0, 0.3, 0.12], [0.04, 0.62, 0.16], [0.4, 0.9, 0.12], [0.9, 1, 0.4], [0, 0.75, 0.5]], main: [0.35, 0.95, 0.3], light: [0.35, 1.15, 0.3], css: '#0a8f3c, #6fe02a, #e4ff72' },
  { ramp: [[0.95, 0.16, 0.42], [1, 0.36, 0.6], [1, 0.5, 0.64], [1, 0.72, 0.74], [1, 0.2, 0.7]], main: [1, 0.5, 0.7], light: [1.25, 0.5, 0.75], css: '#ff3d7a, #ff8fb6, #ffe9e6' },
  { ramp: [[1, 0.1, 0.2], [1, 0.8, 0.1], [0.1, 0.9, 0.4], [0.2, 0.4, 1], [1, 0.2, 0.9]], rain: 1, main: [1, 0.85, 0.5], light: [1, 0.8, 0.75], css: '#ff3355, #ffd23d, #37e07a, #3f8bff, #d64dff' },
  { ramp: [[0.42, 0.18, 0.01], [0.85, 0.48, 0.04], [1, 0.76, 0.2], [1, 0.96, 0.66], [1, 0.6, 0.1]], main: [1, 0.78, 0.25], light: [1.3, 0.85, 0.28], css: '#a8640a, #ffbf33, #fff2b0' },
  { ramp: [[0.05, 0.2, 0.45], [0.18, 0.44, 0.66], [0.42, 0.66, 0.78], [0.66, 0.82, 0.88], [0.3, 0.5, 0.8]], main: [0.7, 0.9, 1], light: [0.6, 0.9, 1.25], css: '#4d8fc4, #a9defa, #ffffff' },
  { ramp: [[0.05, 0.03, 0.16], [0.2, 0.08, 0.4], [0.42, 0.16, 0.6], [0.9, 0.85, 1], [0.12, 0.3, 0.75]], rain: 2, main: [0.6, 0.4, 1], light: [0.55, 0.35, 1.2], css: '#1b0f45, #6a2aa0, #c9b8ff' },
  { ramp: [[0.2, 0.2, 0.28], [0.45, 0.45, 0.55], [0.7, 0.7, 0.8], [1, 1, 1], [0.6, 0.6, 0.8]], rain: 3, main: [0.8, 0.82, 0.95], light: [0.9, 0.85, 1.1], css: '#6d6f80, #ff8fd0, #8fe8ff, #f4f4ff' },
];
export const palette = (p: number, l: Look) => (l.c ? PALETTES[l.c - 1] : CLASSIC[p]);
