/** Compression schemes shown in the settings panel. */

export const COMPRESSION_LEVELS = [
  { level: 1, name: '保真', hint: '尽量保留细节' },
  { level: 2, name: '清晰', hint: '画质优先，体积略小' },
  { level: 3, name: '均衡', hint: '日常默认强度' },
  { level: 4, name: '强力', hint: '明显缩小体积' },
  { level: 5, name: '极限', hint: '优先最小体积' },
]

const LEVEL_PROFILES = {
  1: {
    jpegQuality: 92,
    webpQuality: 90,
    webpMethod: 4,
    avifQuality: 62,
    png: { kind: 'lossless', oxipngLevel: 2 },
  },
  2: {
    jpegQuality: 86,
    webpQuality: 84,
    webpMethod: 4,
    avifQuality: 55,
    png: { kind: 'search', maxColors: 256, ladder: [256, 192, 128], dither: 0.85, oxipngLevel: 2, gate: 'strict' },
  },
  3: {
    jpegQuality: 78,
    webpQuality: 76,
    webpMethod: 5,
    avifQuality: 48,
    png: { kind: 'search', maxColors: 192, ladder: [192, 128, 64, 32, 16, 8, 4], dither: 1, oxipngLevel: 2, gate: 'balanced' },
  },
  4: {
    jpegQuality: 68,
    webpQuality: 64,
    webpMethod: 5,
    avifQuality: 40,
    png: { kind: 'search', maxColors: 96, ladder: [96, 64, 32, 16, 8, 4], dither: 1, oxipngLevel: 3, gate: 'strong' },
  },
  5: {
    jpegQuality: 54,
    webpQuality: 50,
    webpMethod: 6,
    avifQuality: 32,
    png: { kind: 'search', maxColors: 48, ladder: [48, 32, 16, 8, 4], dither: 1, oxipngLevel: 4, gate: 'extreme' },
  },
}

export function normalizeMode(mode) {
  if (mode === 'custom' || mode === 'level' || mode === 'smart') return mode
  return 'smart'
}

export function normalizeLevel(level) {
  const value = Number(level)
  if (Number.isInteger(value) && value >= 1 && value <= 5) return value
  return 3
}

export function usesCustomPanel(mode) {
  return normalizeMode(mode) === 'custom'
}

export function usesSmartSearch(mode) {
  return normalizeMode(mode) === 'smart'
}

/** Resolve encoder targets for the current scheme. Custom mode still reads the panel. */
export function resolveCompressionProfile(settings = {}) {
  const mode = normalizeMode(settings.mode)
  const level = normalizeLevel(settings.level)
  if (mode === 'custom') {
    return {
      mode,
      level,
      search: false,
      allowPhotoPalette: false,
      probeLower: false,
      jpegQuality: Number(settings.quality) || 85,
      webpQuality: Number(settings.quality) || 85,
      webpMethod: Number(settings.webpCustom?.method ?? 4),
      avifQuality: Number(settings.avifCustom?.quality ?? 50),
      png: {
        kind: settings.pngEncoder === 'pngcrush' ? 'lossless' : 'palette',
        colors: Number(settings.pngColors) || 128,
        dither: Number(settings.pngDither ?? 0.5),
        extreme: Boolean(settings.extreme),
        encoder: settings.pngEncoder || 'pngcrush',
      },
    }
  }
  if (mode === 'level') {
    const preset = LEVEL_PROFILES[level]
    return {
      mode,
      level,
      search: false,
      allowPhotoPalette: false,
      probeLower: false,
      ...preset,
      png: {
        ...preset.png,
        colors: preset.png.maxColors || preset.png.colors,
        ladder: preset.png.ladder ? [...preset.png.ladder] : undefined,
        extreme: level >= 4,
        encoder: preset.png.kind === 'lossless' ? 'oxipng' : 'palette',
      },
    }
  }
  return {
    mode: 'smart',
    level,
    search: true,
    allowPhotoPalette: true,
    probeLower: true,
    jpegQuality: 85,
    webpQuality: 85,
    webpMethod: 5,
    avifQuality: 50,
    png: { kind: 'smart', colors: 256, dither: 1, oxipngLevel: 2, extreme: false, encoder: 'palette' },
  }
}
