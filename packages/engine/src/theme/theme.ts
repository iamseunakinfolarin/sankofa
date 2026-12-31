export type Palette = {
  background: string;
  surface: string;
  text: string;
  textMuted: string;
  /** Headings and links on light screens; the single accent on dark screens. */
  accent: string;
  /** Used sparingly: pillar marks and emphasis. */
  emphasis: string;
  border: string;
};

export type Theme = {
  /** Shorts: dark and cinematic. */
  dark: Palette;
  /** Stories and Today: light and typographic. */
  light: Palette;
  /** Font family names. They must match keys of the app's `fonts` map. */
  fonts: {
    display: string;
    ui: string;
    uiBold: string;
    /** Story text. Must draw every letter and tone mark of the languages the app carries. */
    body: string;
    bodyItalic: string;
    bodyBold: string;
  };
};
