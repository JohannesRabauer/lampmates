import type { Lang } from './i18n';
const star = (x: number, y: number, r: number, a = 0) => `<path fill="#ffde00" d="M${Array.from({ length: 10 }, (_, i) => { const q = a + (i * Math.PI) / 5, k = i % 2 ? r * 0.38 : r; return `${(x + Math.sin(q) * k).toFixed(2)} ${(y - Math.cos(q) * k).toFixed(2)}`; }).join('L')}Z"/>`;
const bars = (...c: string[]) => c.map((f, i) => `<path fill="${f}" d="M0 ${(20 / c.length) * i}h30v${20 / c.length + 0.1}H0z"/>`).join('');
const ART: Record<Lang, string> = {
  de: bars('#111', '#d00', '#ffce00'),
  en: '<path fill="#012169" d="M0 0h30v20H0z"/><path stroke="#fff" stroke-width="4" d="M0 0l30 20M30 0L0 20"/><path stroke="#c8102e" stroke-width="1.6" d="M0 0l30 20M30 0L0 20"/><path stroke="#fff" stroke-width="6.6" d="M15 0v20M0 10h30"/><path stroke="#c8102e" stroke-width="4" d="M15 0v20M0 10h30"/>',
  es: bars('#aa151b', '#f1bf00', '#f1bf00', '#aa151b'),
  zh: `<path fill="#de2910" d="M0 0h30v20H0z"/>${star(6, 6, 3.4)}${star(11.5, 2.6, 1.2, 0.4)}${star(13.8, 5, 1.2, 0.9)}${star(13.8, 8.2, 1.2, 0)}${star(11.5, 10.6, 1.2, 0.5)}`,
  ru: bars('#fff', '#0039a6', '#d52b1e'),
  // Arabic is spoken in more than twenty countries, so it gets a letter instead of one country's flag
  ar: '<path fill="#0b7a4b" d="M0 0h30v20H0z"/><text x="15" y="13.5" font-size="15" font-weight="700" text-anchor="middle" fill="#fff" font-family="Rubik, Tahoma, sans-serif">ع</text>',
};
export const flag = (l: Lang) => `<svg class="flag" viewBox="0 0 30 20" aria-hidden="true">${ART[l]}</svg>`;
