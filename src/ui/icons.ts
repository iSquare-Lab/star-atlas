// Inline SVG icons (24×24, stroke-based). Decorative: hidden from assistive technology.
const svg = (body: string, cls = 'icon') =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;

export const icons = {
  search: () => svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  sun: () =>
    svg(
      '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>',
    ),
  moon: () => svg('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
  play: () => svg('<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/>'),
  pause: () => svg('<rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/>'),
  clock: () => svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  pin: () => svg('<path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>'),
  check: () => svg('<path d="M20 6 9 17l-5-5"/>'),
  left: () => svg('<path d="m15 18-6-6 6-6"/>'),
  right: () => svg('<path d="m9 18 6-6-6-6"/>'),
  close: () => svg('<path d="M18 6 6 18M6 6l12 12"/>'),
  compass: () => svg('<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>'),
  sliders: () => svg('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
  star: () => svg('<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>'),
};

/** The app mark: a constellation on a night disc. */
export const logo = (size = 30) => `<svg width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
  <defs><radialGradient id="lg-sky" cx="50%" cy="40%" r="65%"><stop offset="0" stop-color="#2b2f7a"/><stop offset="1" stop-color="#0b0d2a"/></radialGradient></defs>
  <rect width="48" height="48" rx="12" fill="url(#lg-sky)"/>
  <path d="M10 33 19 24l9 4 10-15" fill="none" stroke="#a99bff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>
  <circle cx="10" cy="33" r="2.2" fill="#fff"/><circle cx="19" cy="24" r="2.8" fill="#ffe2b0"/><circle cx="28" cy="28" r="2" fill="#fff"/><circle cx="38" cy="13" r="3.4" fill="#cfe0ff"/>
  <circle cx="34" cy="36" r="1.1" fill="#fff" opacity=".7"/><circle cx="14" cy="14" r="1" fill="#fff" opacity=".6"/>
</svg>`;
