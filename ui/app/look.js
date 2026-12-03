// Applies the look of the UI: theme, text size and font. This is a classic
// script in <head>, so the page never shows the wrong look on the first paint.
// main.js shows the controls and calls window.sandboxLook.set().
(() => {
  // Each theme has a token block in themes.css. 'system' follows the OS.
  // The third value is the group label of the theme list in the box.
  const THEMES = [
    ['system', 'System', 'Automatic'],
    ['light', 'Light', 'Light'],
    ['gruvbox-light', 'Gruvbox Light', 'Light'],
    ['latte', 'Latte', 'Light'],
    ['riso', 'Riso', 'Light'],
    ['dark', 'Dark', 'Dark'],
    ['ayu', 'Ayu', 'Dark'],
    ['gotham', 'Gotham', 'Dark'],
    ['night-owl', 'Night Owl', 'Dark'],
    ['shades-of-purple', 'Shades of Purple', 'Dark'],
    ['srcery', 'Srcery', 'Dark'],
    ['tokyo-night', 'Tokyo Night', 'Dark'],
    ['phosphor', 'Phosphor', 'Dark'],
    ['amber', 'Amber', 'Dark'],
    ['outrun', 'Outrun', 'Dark'],
    ['acid', 'Acid', 'Dark'],
    ['redline', 'Redline', 'Dark'],
    ['cobalt', 'Cobalt', 'Dark'],
    ['cotton-cloud', 'Cotton Cloud', 'Pastel'],
    ['apricot', 'Apricot', 'Pastel'],
    ['seafoam', 'Seafoam', 'Pastel'],
    ['bubblegum', 'Bubblegum', 'Pastel'],
    ['twilight', 'Twilight', 'Pastel'],
    ['lagoon', 'Lagoon', 'Pastel'],
    ['sorbet-pop', 'Sorbet Pop', 'Vivid pastel'],
    ['lagoon-citrus', 'Lagoon Citrus', 'Vivid pastel'],
    ['lavender-voltage', 'Lavender Voltage', 'Vivid pastel'],
    ['peach-cobalt', 'Peach Cobalt', 'Vivid pastel'],
    ['mint-flamingo', 'Mint Flamingo', 'Vivid pastel'],
    ['lemon-grape', 'Lemon Grape', 'Vivid pastel'],
    ['coral-reef', 'Coral Reef', 'Vivid pastel'],
    ['berry-sky', 'Berry Sky', 'Vivid pastel'],
    ['matcha-tangerine', 'Matcha Tangerine', 'Vivid pastel'],
    ['aurora', 'Aurora', 'Vivid pastel'],
  ];
  const STEPS = [100, 110, 120, 135, 150];
  // The zoom never makes the layout narrower than this width (px).
  const MIN_WIDTH = 960;
  // `file`: a font in app/fonts/ (licenses are next to the files). `mono`: the
  // font is also the font of the monospace parts.
  const FONTS = [
    { id: 'system', name: 'System', group: '' },
    { id: 'mono', name: 'System monospace', group: '', mono: true },
    { id: 'atkinson-hyperlegible-next', name: 'Atkinson Hyperlegible Next', group: 'Sans', file: 'atkinson-hyperlegible-next.woff2', weight: '200 800' },
    { id: 'ibm-plex-sans', name: 'IBM Plex Sans', group: 'Sans', file: 'ibm-plex-sans.woff2', weight: '100 700' },
    { id: 'inter', name: 'Inter', group: 'Sans', file: 'inter.woff2', weight: '100 900' },
    { id: 'roboto', name: 'Roboto', group: 'Sans', file: 'roboto.ttf', weight: '100 900' },
    { id: 'commit-mono', name: 'Commit Mono', group: 'Monospace', mono: true, file: 'commit-mono.woff2', weight: '200 700' },
    { id: 'fira-code', name: 'Fira Code', group: 'Monospace', mono: true, file: 'fira-code.woff2', weight: '300 700' },
    { id: 'jetbrains-mono', name: 'JetBrains Mono', group: 'Monospace', mono: true, file: 'jetbrains-mono.ttf', weight: '100 800' },
  ];
  const KEYS = { theme: 'sandbox-theme', size: 'sandbox-size', font: 'sandbox-font' };

  const root = document.documentElement;
  const style = (property, value) => (value ? root.style.setProperty(property, value) : root.style.removeProperty(property));
  const loaded = new Set();
  const look = {};

  function read(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* storage is not available: the choice lasts until the page reloads */
    }
  }

  function applySize() {
    const shown = STEPS.findLast(step => step <= look.size && (innerWidth * 100) / step >= MIN_WIDTH) ?? 100;
    style('zoom', shown === 100 ? null : String(shown / 100));
    // CSS divides viewport units by --k, because the zoom scales them too.
    style('--k', shown === 100 ? null : String(shown / 100));
  }

  function applyFont() {
    const row = FONTS.find(font => font.id === look.font);
    if (row.file && !loaded.has(row.id)) {
      loaded.add(row.id);
      const face = new FontFace(row.name, `url(/app/fonts/${row.file})`, { weight: row.weight });
      document.fonts.add(face);
      // On a failure the browser shows the next font of --sans or --mono.
      face.load().catch(() => console.warn(`[look] Could not load the font ${row.name}`));
    }
    const named = row.file ? `"${row.name}", ` : '';
    const behind = row.mono ? 'var(--mono-0)' : 'var(--sans-0)';
    style('--sans', row.id === 'system' ? null : named + behind);
    style('--mono', row.mono && row.file ? named + behind : null);
  }

  // Each value that is not in its list becomes the default.
  function set({ theme = look.theme, size = look.size, font = look.font }) {
    look.theme = THEMES.some(([id]) => id === theme) ? theme : 'system';
    look.size = STEPS.includes(Number(size)) ? Number(size) : 100;
    look.font = FONTS.some(row => row.id === font) ? font : 'system';
    root.dataset.theme = look.theme;
    applySize();
    applyFont();
    for (const [name, key] of Object.entries(KEYS)) write(key, String(look[name]));
  }

  set({ theme: read(KEYS.theme), size: read(KEYS.size), font: read(KEYS.font) });
  addEventListener('resize', applySize);
  window.sandboxLook = { THEMES, STEPS, FONTS, get: () => ({ ...look }), set };
})();
