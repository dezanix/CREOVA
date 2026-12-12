import type {
  PresentationRecord,
  PresentationSlide,
  SlideChartConfig,
  SlideElement,
  SlideTableConfig,
} from '../types/creova';

export interface PresentationThemePreset {
  id: string;
  name: string;
  category:
    | 'Business'
    | 'Corporate'
    | 'Education'
    | 'Technology'
    | 'Marketing'
    | 'Portfolio'
    | 'Finance'
    | 'Research'
    | 'Minimalist'
    | 'Creative';
  background: string;
  backgroundGradient?: string;
  surfaceColor: string;
  textColor: string;
  mutedColor: string;
  accentColor: string;
  secondaryAccent: string;
  headingFont: string;
  bodyFont: string;
}

export const PRESENTATION_THEMES: PresentationThemePreset[] = [
  {
    id: 'theme-business-atelier',
    name: 'Soft Iris Executive',
    category: 'Business',
    background: '#EEF0F5',
    backgroundGradient: 'linear-gradient(135deg, #EEF0F5 0%, #E3E7F2 100%)',
    surfaceColor: '#FFFFFF',
    textColor: '#1E293B',
    mutedColor: '#64748B',
    accentColor: '#8174D9',
    secondaryAccent: '#C6F1DF',
    headingFont: 'Outfit',
    bodyFont: 'Plus Jakarta Sans',
  },
  {
    id: 'theme-corporate-slate',
    name: 'Nordic Slate Pro',
    category: 'Corporate',
    background: '#F8FAFC',
    surfaceColor: '#FFFFFF',
    textColor: '#0F172A',
    mutedColor: '#475569',
    accentColor: '#2563EB',
    secondaryAccent: '#DBEAFE',
    headingFont: 'Montserrat',
    bodyFont: 'DM Sans',
  },
  {
    id: 'theme-education-warm',
    name: 'Campus Warmth',
    category: 'Education',
    background: '#FFFDF7',
    backgroundGradient: 'linear-gradient(135deg, #FFFDF7 0%, #FEF3C7 100%)',
    surfaceColor: '#FFFFFF',
    textColor: '#292524',
    mutedColor: '#78716C',
    accentColor: '#D97706',
    secondaryAccent: '#FDE68A',
    headingFont: 'Fraunces',
    bodyFont: 'Plus Jakarta Sans',
  },
  {
    id: 'theme-tech-midnight',
    name: 'Quantum Dark',
    category: 'Technology',
    background: '#0F172A',
    backgroundGradient: 'linear-gradient(135deg, #0F172A 0%, #1E1B4B 100%)',
    surfaceColor: '#1E293B',
    textColor: '#F8FAFC',
    mutedColor: '#94A3B8',
    accentColor: '#38BDF8',
    secondaryAccent: '#818CF8',
    headingFont: 'Space Grotesk',
    bodyFont: 'IBM Plex Mono',
  },
  {
    id: 'theme-marketing-coral',
    name: 'Campaign Pop',
    category: 'Marketing',
    background: '#FFF5F5',
    backgroundGradient: 'linear-gradient(135deg, #FFF5F5 0%, #FFE4E6 100%)',
    surfaceColor: '#FFFFFF',
    textColor: '#1F2937',
    mutedColor: '#6B7280',
    accentColor: '#E11D48',
    secondaryAccent: '#FDE047',
    headingFont: 'Syne',
    bodyFont: 'DM Sans',
  },
  {
    id: 'theme-portfolio-gallery',
    name: 'Editorial Gallery',
    category: 'Portfolio',
    background: '#F5F4F0',
    surfaceColor: '#FFFFFF',
    textColor: '#18181B',
    mutedColor: '#71717A',
    accentColor: '#18181B',
    secondaryAccent: '#D4D4D8',
    headingFont: 'Playfair Display',
    bodyFont: 'Lora',
  },
  {
    id: 'theme-finance-emerald',
    name: 'Capital Ledger',
    category: 'Finance',
    background: '#F2FBF7',
    surfaceColor: '#FFFFFF',
    textColor: '#064E3B',
    mutedColor: '#4B5563',
    accentColor: '#059669',
    secondaryAccent: '#A7F3D0',
    headingFont: 'Outfit',
    bodyFont: 'DM Sans',
  },
  {
    id: 'theme-research-indigo',
    name: 'Academic Monograph',
    category: 'Research',
    background: '#FFFFFF',
    surfaceColor: '#F8FAFC',
    textColor: '#1E293B',
    mutedColor: '#64748B',
    accentColor: '#4338CA',
    secondaryAccent: '#E0E7FF',
    headingFont: 'Merriweather',
    bodyFont: 'Plus Jakarta Sans',
  },
  {
    id: 'theme-minimalist-swiss',
    name: 'Swiss Grid Pure',
    category: 'Minimalist',
    background: '#FAFAFA',
    surfaceColor: '#FFFFFF',
    textColor: '#111111',
    mutedColor: '#737373',
    accentColor: '#EF4444',
    secondaryAccent: '#E5E5E5',
    headingFont: 'Poppins',
    bodyFont: 'Inter',
  },
  {
    id: 'theme-creative-pastel',
    name: 'Studio Prism',
    category: 'Creative',
    background: '#F3EEFC',
    backgroundGradient: 'linear-gradient(135deg, #F3EEFC 0%, #E0F2FE 55%, #FCE7F3 100%)',
    surfaceColor: '#FFFFFF',
    textColor: '#2D2A44',
    mutedColor: '#5B567A',
    accentColor: '#7C3AED',
    secondaryAccent: '#EC4899',
    headingFont: 'Bricolage Grotesque',
    bodyFont: 'Plus Jakarta Sans',
  },
];

export const BACKGROUND_GRADIENT_PRESETS: Array<{name: string; bg: string; gradient: string}> = [
  {name: 'Soft Mist', bg: '#EEF0F5', gradient: 'linear-gradient(135deg, #EEF0F5 0%, #E0E5F2 100%)'},
  {name: 'Iris Pastel', bg: '#EDE9FE', gradient: 'linear-gradient(135deg, #EDE9FE 0%, #DBEAFE 50%, #FCE7F3 100%)'},
  {name: 'Midnight Nebula', bg: '#0F172A', gradient: 'linear-gradient(135deg, #0F172A 0%, #1E1B4B 60%, #312E81 100%)'},
  {name: 'Emerald Studio', bg: '#ECFDF5', gradient: 'linear-gradient(135deg, #ECFDF5 0%, #D1FAE5 100%)'},
  {name: 'Warm Dawn', bg: '#FFF7ED', gradient: 'linear-gradient(135deg, #FFF7ED 0%, #FFEDD5 50%, #FFE4E6 100%)'},
  {name: 'Noir Charcoal', bg: '#18181B', gradient: 'linear-gradient(135deg, #18181B 0%, #27272A 100%)'},
];

export const SLIDE_STICKER_SVGS: Array<{id: string; name: string; markup: string}> = [
  {
    id: 'stk-spark',
    name: 'Spark Emblem',
    markup:
      '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path d="M50 6 L61 39 L94 50 L61 61 L50 94 L39 61 L6 50 L39 39 Z" fill="#8174D9"/></svg>',
  },
  {
    id: 'stk-target',
    name: 'Target Bullseye',
    markup:
      '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><circle cx="50" cy="50" r="44" fill="#FFE4E6"/><circle cx="50" cy="50" r="28" fill="#FB7185"/><circle cx="50" cy="50" r="12" fill="#E11D48"/></svg>',
  },
  {
    id: 'stk-check',
    name: 'Verified Badge',
    markup:
      '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><circle cx="50" cy="50" r="44" fill="#10B981"/><path d="M30 52 L44 66 L72 36" fill="none" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  },
  {
    id: 'stk-prism',
    name: 'Prism Mark',
    markup:
      '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><polygon points="50,8 92,86 8,86" fill="#6366F1"/><polygon points="50,8 92,86 50,64" fill="#A5B4FC"/></svg>',
  },
  {
    id: 'stk-wave',
    name: 'Accent Wave',
    markup:
      '<svg viewBox="0 0 160 60" xmlns="http://www.w3.org/2000/svg"><path d="M6 34 C 36 8, 66 56, 98 28 C 122 8, 138 42, 154 22" fill="none" stroke="#8174D9" stroke-width="10" stroke-linecap="round"/></svg>',
  },
  {
    id: 'stk-crown',
    name: 'Milestone Crown',
    markup:
      '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><path d="M12 76 L20 30 L42 52 L50 22 L58 52 L80 30 L88 76 Z" fill="#F59E0B" stroke="#D97706" stroke-width="4" stroke-linejoin="round"/></svg>',
  },
];

export function getDeckDimensions(deck?: Pick<PresentationRecord, 'aspect' | 'customWidth' | 'customHeight'>): {
  width: number;
  height: number;
} {
  if (!deck) return {width: 960, height: 540};
  if (deck.aspect === '4:3') return {width: 960, height: 720};
  if (deck.aspect === '16:10') return {width: 960, height: 600};
  if (deck.aspect === 'custom') {
    return {
      width: Math.max(480, Math.min(2560, deck.customWidth || 960)),
      height: Math.max(360, Math.min(1800, deck.customHeight || 540)),
    };
  }
  return {width: 960, height: 540};
}

export function createDefaultChartConfig(accent = '#8174D9'): SlideChartConfig {
  return {
    chartType: 'column',
    title: 'Quarterly Performance',
    categories: ['Q1', 'Q2', 'Q3', 'Q4'],
    series: [
      {id: 'ser-1', name: 'Revenue ($K)', color: accent, values: [42, 68, 84, 112]},
      {id: 'ser-2', name: 'Target ($K)', color: '#10B981', values: [40, 60, 75, 95]},
    ],
    showLegend: true,
    showLabels: true,
    showGridlines: true,
    xAxisLabel: 'Quarter',
    yAxisLabel: 'USD ($K)',
  };
}

export function createDefaultTableConfig(accent = '#8174D9'): SlideTableConfig {
  return {
    rows: [
      ['Initiative', 'Owner', 'Target', 'Status'],
      ['Design System v3', 'Studio Team', 'Q1 2026', 'Live'],
      ['Interactive Decks', 'Product', 'Q2 2026', 'In Progress'],
      ['Offline Export', 'Core Engine', 'Q3 2026', 'Verified'],
    ],
    headerBg: accent,
    headerColor: '#FFFFFF',
    cellBg: '#FFFFFF',
    cellColor: '#1E293B',
    borderColor: '#CBD5E1',
    fontSize: 15,
  };
}

export function buildSlideLayoutElements(
  slide: PresentationSlide,
  w: number,
  h: number,
  theme?: PresentationThemePreset
): SlideElement[] {
  const accent = slide.accentColor || theme?.accentColor || '#8174D9';
  const font = slide.fontFamily || theme?.headingFont || 'Outfit';
  const bodyFont = theme?.bodyFont || 'Plus Jakarta Sans';
  const textColor = theme?.textColor || (isDarkHex(slide.background) ? '#F8FAFC' : '#0F172A');
  const mutedColor = theme?.mutedColor || (isDarkHex(slide.background) ? '#94A3B8' : '#475569');
  const cardBg = theme?.surfaceColor || (isDarkHex(slide.background) ? '#1E293B' : '#FFFFFF');
  const uid = (suffix: string) => `${slide.id}-${suffix}-${Math.random().toString(36).slice(2, 6)}`;

  const bar: SlideElement = {
    id: uid('bar'),
    kind: 'shape',
    shapeType: 'rect',
    name: 'Accent Bar',
    x: 0,
    y: 0,
    w: 16,
    h,
    rotation: 0,
    opacity: 1,
    zIndex: 0,
    fill: accent,
    stroke: 'transparent',
    strokeWidth: 0,
    role: 'accent-bar',
  };

  const footer: SlideElement = {
    id: uid('footer'),
    kind: 'text',
    name: 'Slide Footer',
    x: 56,
    y: h - 42,
    w: 420,
    h: 28,
    rotation: 0,
    opacity: 0.85,
    zIndex: 9,
    text: slide.title || 'Presentation',
    fontFamily: bodyFont,
    fontSize: 13,
    fontWeight: '500',
    color: mutedColor,
    textAlign: 'left',
    role: 'footer',
  };

  if (slide.layout === 'blank') {
    return [bar, footer];
  }

  if (slide.layout === 'split') {
    return [
      bar,
      {
        id: uid('sub'),
        kind: 'text',
        name: 'Kicker',
        x: 56,
        y: 84,
        w: 380,
        h: 34,
        rotation: 0,
        opacity: 1,
        zIndex: 1,
        text: (slide.subheading || 'KEY INSIGHT').toUpperCase(),
        fontFamily: 'JetBrains Mono',
        fontSize: 13,
        fontWeight: '700',
        letterSpacing: 1.5,
        color: accent,
        role: 'subheading',
      },
      {
        id: uid('head'),
        kind: 'text',
        name: 'Heading',
        x: 56,
        y: 126,
        w: 390,
        h: 160,
        rotation: 0,
        opacity: 1,
        zIndex: 2,
        text: slide.heading || 'Modular Creative Strategy',
        fontFamily: font,
        fontSize: 40,
        fontWeight: '700',
        lineHeight: 1.15,
        color: textColor,
        role: 'heading',
      },
      {
        id: uid('card'),
        kind: 'shape',
        shapeType: 'rounded-rect',
        name: 'Feature Panel',
        x: 476,
        y: 86,
        w: w - 532,
        h: h - 172,
        rotation: 0,
        opacity: 1,
        zIndex: 1,
        fill: cardBg,
        stroke: '#E2E8F0',
        strokeWidth: 1,
        borderRadius: 22,
        shadow: '0 12px 28px rgba(15,23,42,0.08)',
      },
      {
        id: uid('body'),
        kind: 'text',
        name: 'Body Copy',
        x: 508,
        y: 126,
        w: w - 596,
        h: h - 240,
        rotation: 0,
        opacity: 1,
        zIndex: 3,
        text: slide.body || 'Add structured copy, bulleted highlights, or data summaries here.',
        fontFamily: bodyFont,
        fontSize: 19,
        lineHeight: 1.55,
        color: isDarkHex(cardBg) ? '#E2E8F0' : '#334155',
        role: 'body',
      },
      footer,
    ];
  }

  if (slide.layout === 'statement') {
    return [
      bar,
      {
        id: uid('head'),
        kind: 'text',
        name: 'Statement',
        x: 96,
        y: Math.round(h * 0.3),
        w: w - 192,
        h: 150,
        rotation: 0,
        opacity: 1,
        zIndex: 2,
        text: slide.heading || 'Great slides combine clarity with tactile visual craft.',
        fontFamily: font,
        fontSize: 44,
        fontWeight: '700',
        lineHeight: 1.2,
        textAlign: 'center',
        verticalAlign: 'middle',
        color: textColor,
        role: 'heading',
      },
      {
        id: uid('sub'),
        kind: 'text',
        name: 'Attribution',
        x: 160,
        y: Math.round(h * 0.64),
        w: w - 320,
        h: 40,
        rotation: 0,
        opacity: 1,
        zIndex: 2,
        text: slide.subheading || 'Key Takeaway',
        fontFamily: bodyFont,
        fontSize: 18,
        fontWeight: '600',
        textAlign: 'center',
        color: accent,
        role: 'subheading',
      },
      footer,
    ];
  }

  if (slide.layout === 'metrics') {
    const cards = [
      {val: '100%', label: 'Offline Ready'},
      {val: '4K', label: 'Vector & PDF Export'},
      {val: '9×', label: 'Faster Slide Decks'},
    ];
    const cardW = Math.floor((w - 160) / 3);
    const kpiEls: SlideElement[] = cards.flatMap((c, i) => {
      const cx = 56 + i * (cardW + 24);
      return [
        {
          id: uid(`mcard-${i}`),
          kind: 'shape' as const,
          shapeType: 'rounded-rect' as const,
          name: `KPI Card ${i + 1}`,
          x: cx,
          y: 168,
          w: cardW,
          h: 220,
          rotation: 0,
          opacity: 1,
          zIndex: 1,
          fill: cardBg,
          stroke: '#E2E8F0',
          strokeWidth: 1,
          borderRadius: 20,
          shadow: '0 10px 24px rgba(15,23,42,0.07)',
        },
        {
          id: uid(`mval-${i}`),
          kind: 'text' as const,
          name: `Metric Value ${i + 1}`,
          x: cx + 24,
          y: 206,
          w: cardW - 48,
          h: 72,
          rotation: 0,
          opacity: 1,
          zIndex: 2,
          text: c.val,
          fontFamily: font,
          fontSize: 52,
          fontWeight: '800' as const,
          color: accent,
        },
        {
          id: uid(`mlbl-${i}`),
          kind: 'text' as const,
          name: `Metric Label ${i + 1}`,
          x: cx + 24,
          y: 294,
          w: cardW - 48,
          h: 56,
          rotation: 0,
          opacity: 1,
          zIndex: 2,
          text: c.label,
          fontFamily: bodyFont,
          fontSize: 18,
          fontWeight: '600' as const,
          color: isDarkHex(cardBg) ? '#CBD5E1' : '#334155',
        },
      ];
    });

    return [
      bar,
      {
        id: uid('head'),
        kind: 'text',
        name: 'Metrics Title',
        x: 56,
        y: 64,
        w: w - 120,
        h: 68,
        rotation: 0,
        opacity: 1,
        zIndex: 2,
        text: slide.heading || 'Key Growth Metrics',
        fontFamily: font,
        fontSize: 38,
        fontWeight: '700',
        color: textColor,
        role: 'heading',
      },
      ...kpiEls,
      footer,
    ];
  }

  if (slide.layout === 'comparison') {
    const colW = Math.floor((w - 144) / 2);
    return [
      bar,
      {
        id: uid('head'),
        kind: 'text',
        name: 'Comparison Title',
        x: 56,
        y: 56,
        w: w - 120,
        h: 64,
        rotation: 0,
        opacity: 1,
        zIndex: 2,
        text: slide.heading || 'Before & After Comparison',
        fontFamily: font,
        fontSize: 36,
        fontWeight: '700',
        color: textColor,
        role: 'heading',
      },
      {
        id: uid('left-card'),
        kind: 'shape',
        shapeType: 'rounded-rect',
        name: 'Option A Card',
        x: 56,
        y: 142,
        w: colW,
        h: h - 220,
        rotation: 0,
        opacity: 1,
        zIndex: 1,
        fill: cardBg,
        stroke: '#E2E8F0',
        strokeWidth: 1,
        borderRadius: 20,
      },
      {
        id: uid('left-txt'),
        kind: 'text',
        name: 'Option A Copy',
        x: 80,
        y: 170,
        w: colW - 48,
        h: h - 270,
        rotation: 0,
        opacity: 1,
        zIndex: 2,
        text: 'Legacy Workflow\nDisconnected files\nManual chart updates\nStatic PDF handoffs',
        fontFamily: bodyFont,
        fontSize: 18,
        lineHeight: 1.7,
        listType: 'bullet',
        color: isDarkHex(cardBg) ? '#CBD5E1' : '#334155',
      },
      {
        id: uid('right-card'),
        kind: 'shape',
        shapeType: 'rounded-rect',
        name: 'Option B Card',
        x: 88 + colW,
        y: 142,
        w: colW,
        h: h - 220,
        rotation: 0,
        opacity: 1,
        zIndex: 1,
        fill: cardBg,
        stroke: accent,
        strokeWidth: 2,
        borderRadius: 20,
      },
      {
        id: uid('right-txt'),
        kind: 'text',
        name: 'Option B Copy',
        x: 112 + colW,
        y: 170,
        w: colW - 48,
        h: h - 270,
        rotation: 0,
        opacity: 1,
        zIndex: 2,
        text: 'CREOVA Suite\nUnified interactive stage\nLive editable charts\nNative PPTX, PDF, SVG & Video',
        fontFamily: bodyFont,
        fontSize: 18,
        lineHeight: 1.7,
        listType: 'bullet',
        color: isDarkHex(cardBg) ? '#F8FAFC' : '#0F172A',
      },
      footer,
    ];
  }

  if (slide.layout === 'chart') {
    return [
      bar,
      {
        id: uid('head'),
        kind: 'text',
        name: 'Chart Heading',
        x: 56,
        y: 48,
        w: w - 120,
        h: 58,
        rotation: 0,
        opacity: 1,
        zIndex: 2,
        text: slide.heading || 'Quarterly Analytics Overview',
        fontFamily: font,
        fontSize: 34,
        fontWeight: '700',
        color: textColor,
        role: 'heading',
      },
      {
        id: uid('chart'),
        kind: 'chart',
        name: 'Data Chart',
        x: 56,
        y: 122,
        w: w - 112,
        h: h - 186,
        rotation: 0,
        opacity: 1,
        zIndex: 2,
        chart: createDefaultChartConfig(accent),
      },
      footer,
    ];
  }

  // 'title' hero layout
  return [
    bar,
    {
      id: uid('sub'),
      kind: 'text',
      name: 'Subtitle',
      x: 64,
      y: 110,
      w: w - 160,
      h: 36,
      rotation: 0,
      opacity: 1,
      zIndex: 1,
      text: (slide.subheading || 'OFFLINE-FIRST PRESENTATION SUITE').toUpperCase(),
      fontFamily: 'JetBrains Mono',
      fontSize: 14,
      fontWeight: '700',
      letterSpacing: 2,
      color: accent,
      role: 'subheading',
    },
    {
      id: uid('head'),
      kind: 'text',
      name: 'Main Title',
      x: 64,
      y: 158,
      w: w - 160,
      h: 148,
      rotation: 0,
      opacity: 1,
      zIndex: 2,
      text: slide.heading || 'CREOVA Creative System',
      fontFamily: font,
      fontSize: 52,
      fontWeight: '800',
      lineHeight: 1.12,
      color: textColor,
      role: 'heading',
    },
    {
      id: uid('body'),
      kind: 'text',
      name: 'Intro Copy',
      x: 64,
      y: 318,
      w: w - 210,
      h: 128,
      rotation: 0,
      opacity: 1,
      zIndex: 2,
      text:
        slide.body ||
        'Combine precision vector layouts, editable charts, custom typography, and live transitions in a single workspace.',
      fontFamily: bodyFont,
      fontSize: 20,
      lineHeight: 1.5,
      color: mutedColor,
      role: 'body',
    },
    footer,
  ];
}

export function isDarkHex(hex?: string): boolean {
  if (!hex || !hex.startsWith('#')) return false;
  const clean = hex.replace('#', '');
  if (clean.length !== 6 && clean.length !== 3) return false;
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum < 0.45;
}

export function createSlideFromLayout(
  index: number,
  layout: PresentationSlide['layout'] = 'title',
  w = 960,
  h = 540,
  theme?: PresentationThemePreset
): PresentationSlide {
  const slide: PresentationSlide = {
    id: `slide-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 5)}`,
    title: `Slide ${index}`,
    section: 'Main Deck',
    layout,
    background: theme?.background || '#EEF0F5',
    backgroundGradient: theme?.backgroundGradient,
    accentColor: theme?.accentColor || '#8174D9',
    heading: index === 1 ? 'CREOVA Creative System' : `Section Highlight ${index}`,
    subheading: theme ? `${theme.category} Presentation` : 'Offline-first modular workflow',
    body: 'Double-click any text box, chart, or table directly on the slide to edit content and styling.',
    notes: `Speaker talking points for slide ${index}.`,
    transition: 'fade',
    transitionDurationMs: 350,
    fontFamily: theme?.headingFont || 'Outfit',
  };
  slide.elements = buildSlideLayoutElements(slide, w, h, theme);
  return slide;
}

export function buildThemeTemplateDeck(theme: PresentationThemePreset): PresentationRecord {
  const w = 960;
  const h = 540;
  const s1 = createSlideFromLayout(1, 'title', w, h, theme);
  s1.heading = `${theme.category} Strategy Deck`;
  s1.subheading = `${theme.name} Template`;
  s1.elements = buildSlideLayoutElements(s1, w, h, theme);

  const s2 = createSlideFromLayout(2, 'split', w, h, theme);
  s2.section = 'Insights';
  s2.heading = 'Core Priorities & Roadmap';
  s2.elements = buildSlideLayoutElements(s2, w, h, theme);

  const s3 = createSlideFromLayout(3, 'chart', w, h, theme);
  s3.section = 'Data & Metrics';
  s3.heading = 'Performance Trajectory';
  s3.elements = buildSlideLayoutElements(s3, w, h, theme);

  const s4 = createSlideFromLayout(4, 'metrics', w, h, theme);
  s4.section = 'Data & Metrics';
  s4.heading = 'Key Impact Highlights';
  s4.elements = buildSlideLayoutElements(s4, w, h, theme);

  return {
    id: `deck-${Date.now()}`,
    name: `${theme.category} — ${theme.name}`,
    aspect: '16:9',
    themeId: theme.id,
    sections: ['Main Deck', 'Insights', 'Data & Metrics'],
    slides: [s1, s2, s3, s4],
    updatedAt: Date.now(),
  };
}

export function buildDiagramSvg(
  type: NonNullable<SlideElement['diagramType']>,
  nodes: string[],
  accent = '#8174D9',
  textColor = '#1E293B'
): string {
  const items = nodes.length ? nodes : ['Discover', 'Design', 'Deliver'];
  if (type === 'timeline') {
    const stepW = 540 / Math.max(1, items.length);
    return `<svg viewBox="0 0 600 180" xmlns="http://www.w3.org/2000/svg">
      <line x1="40" y1="88" x2="560" y2="88" stroke="${accent}" stroke-width="5" stroke-linecap="round"/>
      ${items
        .map((label, i) => {
          const cx = 60 + i * stepW + stepW * 0.35;
          return `<circle cx="${cx}" cy="88" r="16" fill="${accent}" stroke="#FFFFFF" stroke-width="4"/>
            <text x="${cx}" y="54" text-anchor="middle" font-size="13" font-weight="700" fill="${textColor}">${escapeXml(label)}</text>
            <text x="${cx}" y="128" text-anchor="middle" font-size="11" fill="#64748B">Phase ${i + 1}</text>`;
        })
        .join('')}
    </svg>`;
  }

  if (type === 'cycle') {
    const cx = 180;
    const cy = 120;
    const r = 74;
    return `<svg viewBox="0 0 360 240" xmlns="http://www.w3.org/2000/svg">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${accent}" stroke-width="4" stroke-dasharray="8 5"/>
      ${items
        .slice(0, 5)
        .map((label, i, arr) => {
          const a = (i / arr.length) * Math.PI * 2 - Math.PI / 2;
          const x = cx + Math.cos(a) * r;
          const y = cy + Math.sin(a) * r;
          return `<rect x="${x - 46}" y="${y - 20}" width="92" height="40" rx="14" fill="#FFFFFF" stroke="${accent}" stroke-width="2.5"/>
            <text x="${x}" y="${y + 4}" text-anchor="middle" font-size="11" font-weight="700" fill="${textColor}">${escapeXml(label.slice(0, 12))}</text>`;
        })
        .join('')}
    </svg>`;
  }

  if (type === 'org') {
    const subs = items.slice(1, 4);
    return `<svg viewBox="0 0 560 220" xmlns="http://www.w3.org/2000/svg">
      <rect x="200" y="16" width="160" height="48" rx="12" fill="${accent}"/>
      <text x="280" y="45" text-anchor="middle" font-size="14" font-weight="700" fill="#FFFFFF">${escapeXml(items[0] || 'Lead')}</text>
      <line x1="280" y1="64" x2="280" y2="104" stroke="#94A3B8" stroke-width="2.5"/>
      <line x1="90" y1="104" x2="470" y2="104" stroke="#94A3B8" stroke-width="2.5"/>
      ${subs
        .map((s, i) => {
          const x = 20 + i * 185;
          return `<line x1="${x + 75}" y1="104" x2="${x + 75}" y2="132" stroke="#94A3B8" stroke-width="2.5"/>
            <rect x="${x}" y="132" width="150" height="52" rx="12" fill="#FFFFFF" stroke="${accent}" stroke-width="2"/>
            <text x="${x + 75}" y="163" text-anchor="middle" font-size="13" font-weight="600" fill="${textColor}">${escapeXml(s)}</text>`;
        })
        .join('')}
    </svg>`;
  }

  if (type === 'mindmap') {
    const branches = items.slice(1, 5);
    return `<svg viewBox="0 0 560 240" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="280" cy="120" rx="74" ry="34" fill="${accent}"/>
      <text x="280" y="125" text-anchor="middle" font-size="14" font-weight="700" fill="#FFFFFF">${escapeXml(items[0] || 'Core Idea')}</text>
      ${branches
        .map((b, i) => {
          const isRight = i % 2 === 0;
          const bx = isRight ? 430 : 30;
          const by = i < 2 ? 32 : 168;
          const lineX = isRight ? 354 : 206;
          return `<path d="M ${lineX} 120 Q ${(lineX + bx + 50) / 2} ${by + 20} ${isRight ? bx : bx + 100} ${by + 20}" fill="none" stroke="${accent}" stroke-width="2.5"/>
            <rect x="${bx}" y="${by}" width="104" height="40" rx="12" fill="#FFFFFF" stroke="${accent}" stroke-width="2"/>
            <text x="${bx + 52}" y="${by + 24}" text-anchor="middle" font-size="12" font-weight="600" fill="${textColor}">${escapeXml(b.slice(0, 12))}</text>`;
        })
        .join('')}
    </svg>`;
  }

  if (type === 'comparison') {
    return `<svg viewBox="0 0 560 200" xmlns="http://www.w3.org/2000/svg">
      <rect x="16" y="16" width="248" height="168" rx="16" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/>
      <rect x="296" y="16" width="248" height="168" rx="16" fill="#FFFFFF" stroke="${accent}" stroke-width="3"/>
      <text x="140" y="54" text-anchor="middle" font-size="16" font-weight="700" fill="${textColor}">${escapeXml(items[0] || 'Option A')}</text>
      <text x="420" y="54" text-anchor="middle" font-size="16" font-weight="700" fill="${accent}">${escapeXml(items[1] || 'Option B')}</text>
      <text x="140" y="108" text-anchor="middle" font-size="12" fill="#64748B">${escapeXml(items[2] || 'Standard Baseline')}</text>
      <text x="420" y="108" text-anchor="middle" font-size="12" fill="${textColor}">${escapeXml(items[3] || 'Recommended Path')}</text>
    </svg>`;
  }

  // default: horizontal process chevron/cards
  const wBox = 560 / Math.max(1, items.length);
  return `<svg viewBox="0 0 580 140" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <marker id="arr" markerWidth="6" markerHeight="6" refX="4" refY="3" orient="auto">
        <path d="M0,0 L6,3 L0,6 Z" fill="${accent}"/>
      </marker>
    </defs>
    ${items
      .map((label, i) => {
        const x = 12 + i * wBox;
        return `<rect x="${x}" y="28" width="${wBox - 24}" height="82" rx="16" fill="${i === 0 ? accent : '#FFFFFF'}" stroke="${accent}" stroke-width="2.5"/>
          <text x="${x + (wBox - 24) / 2}" y="74" text-anchor="middle" font-size="14" font-weight="700" fill="${i === 0 ? '#FFFFFF' : textColor}">${escapeXml(label.slice(0, 14))}</text>
          ${i < items.length - 1 ? `<path d="M ${x + wBox - 20} 69 L ${x + wBox - 6} 69" stroke="${accent}" stroke-width="3" marker-end="url(#arr)"/>` : ''}`;
      })
      .join('')}
  </svg>`;
}

export function escapeXml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
