/*! Icons: Lucide 1.96.0 (https://lucide.dev), ISC License, Copyright (c) 2026 Lucide Icons and Contributors.
 * Some of them are derived from Feather, MIT License, Copyright (c) 2013-present Cole Bemis.
 * Both licences in full: /apps/kleoth/icons-license.txt
 * "screen", "back15", "lyre" and "recordingSign" are Kleoth's own. */

const LUCIDE: Record<string, string> = {
  sidebar: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/>',
  people: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><path d="M16 3.128a4 4 0 0 1 0 7.744"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><circle cx="9" cy="7" r="4"/>',
  mic: '<path d="M12 19v3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><rect x="9" y="2" width="6" height="13" rx="3"/>',
  sound: '<path d="M2 10v3"/><path d="M6 6v11"/><path d="M10 3v18"/><path d="M14 8v7"/><path d="M18 5v13"/><path d="M22 10v3"/>',
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  search: '<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>',
  filter: '<path d="M2 5h20"/><path d="M6 12h12"/><path d="M9 19h6"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  more: '<circle cx="12" cy="12" r="10"/><path d="M17 12h.01"/><path d="M12 12h.01"/><path d="M7 12h.01"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  up: '<path d="m18 15-6-6-6 6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  play: '<path fill="currentColor" d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/>',
  pause: '<rect fill="currentColor" x="14" y="3" width="5" height="18" rx="1"/><rect fill="currentColor" x="5" y="3" width="5" height="18" rx="1"/>',
  close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  clear: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  warning: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  stop: '<rect fill="currentColor" width="18" height="18" x="3" y="3" rx="2"/>',
  record: '<circle cx="12" cy="12" r="10"/><circle fill="currentColor" cx="12" cy="12" r="4"/>',
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  trash: '<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  calendar: '<path d="M8 2v3"/><path d="M16 2v3"/><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
};

const OWN: Record<string, string> = {
  screen: '<rect x="2" y="4" width="20" height="15" rx="2.500" stroke-dasharray="3.200 2.600"/><circle cx="20" cy="18" r="6" fill="var(--under,transparent)" stroke="none"/><circle cx="20" cy="18" r="3.600" fill="currentColor" stroke="none"/>',
  back15: '<path d="M12 4a8.500 8.500 0 1 1-7.600 4.700"/><path d="M12.800 1 9.300 4l3.500 3"/><text x="12.200" y="15.800" text-anchor="middle" font-size="8.500" font-weight="600" fill="currentColor" stroke="none">15</text>',
};

export const icon = (name: string, size = 16, weight = 1.7): string =>
  `<svg class="i" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${weight}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${LUCIDE[name] ?? OWN[name]}</svg>`;

/** Kleoth's mark, as it stands in the menu bar. */
export const lyre =
  `<svg height="17" viewBox="25 0 206 266" fill="none" stroke="currentColor" stroke-linecap="round" aria-hidden="true"><path fill="currentColor" stroke="none" fill-rule="evenodd" d="M69 45C54 46 48 30 55 22 65 10 86 20 91 40 99 70 82 100 73 132 65 160 75 181 94 181 106 181 110 171 105 162L151 162C146 171 150 181 162 181 181 181 191 160 183 132 174 100 157 70 165 40 170 20 191 10 201 22 208 30 202 46 187 45 179 44 177 35 181 31 169 36 171 61 182 87 191 110 210 143 207 169 204 195 187 213 157 223 157 232 164 237 176 238L176 246 80 246 80 238C92 237 99 232 99 223 69 213 52 195 49 169 46 143 65 110 74 87 85 61 87 36 75 31 79 35 77 44 69 45Z"/><path stroke-width="11" d="M78 63H178"/><path stroke-width="7" d="M108 67V162M128 67V162M148 67V162"/></svg>`;

/** What stands there instead while something is recorded: a ring with a dot, in the bar's own colour. */
export const recordingSign =
  `<svg width="17" height="17" viewBox="0 0 17 17" fill="none" aria-hidden="true"><circle cx="8.5" cy="8.5" r="6.8" stroke="currentColor" stroke-width="1.4"/><circle cx="8.5" cy="8.5" r="2.8" fill="currentColor"/></svg>`;
