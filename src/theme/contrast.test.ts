import { describe, expect, it } from 'vitest';
import Colors from './colors';

/** Luminância relativa sRGB (WCAG 2.x). */
export function luminance(hex: string): number {
  const n = parseInt(hex.replace('#', ''), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/** Razão de contraste WCAG 2.x entre duas cores hex (1..21). */
export function contrastRatio(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

const MIN = 4.5; // WCAG AA, texto normal

const BADGE_PAIRS: Array<[string, string, string]> = [
  ['info/infoLight (Badge agendada)', Colors.info, Colors.infoLight],
  ['successText/successLight (Badge confirmada/concluída, RiskBadge baixo)', Colors.successText, Colors.successLight],
  ['errorText/errorLight (Badge cancelada, RiskBadge alto)', Colors.errorText, Colors.errorLight],
  ['warning/warningLight (Badge pendente, RiskBadge médio)', Colors.warning, Colors.warningLight],
];

describe('contraste WCAG', () => {
  it('calcula razões conhecidas', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 0);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
  });

  it.each(BADGE_PAIRS)('%s >= 4.5:1', (name, fg, bg) => {
    console.log(name, fg, bg, contrastRatio(fg, bg).toFixed(2));
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(MIN);
  });

  // FE-04 (ConsultaHojeCard): contagem e CTA "Entrar na consulta".
  it.each([
    ['primaryDark/card (contagem regressiva)', Colors.primaryDark, Colors.card],
    ['textOnPrimary/primaryDark (CTA do card)', Colors.textOnPrimary, Colors.primaryDark],
    ['textPrimary/card (título do card)', Colors.textPrimary, Colors.card],
  ])('%s >= 4.5:1', (_name, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(MIN);
  });

  it.each([
    ['card', Colors.card],
    ['bg', Colors.bg],
    ['inputBg', Colors.inputBg],
    ['accentSoft', Colors.accentSoft],
    ['borderLight', Colors.borderLight],
  ])('textMuted/textSecondary sobre %s >= 4.5:1', (name, bg) => {
    console.log('textMuted/' + name, contrastRatio(Colors.textMuted, bg).toFixed(2));
    expect(contrastRatio(Colors.textMuted, bg)).toBeGreaterThanOrEqual(MIN);
    expect(contrastRatio(Colors.textSecondary, bg)).toBeGreaterThanOrEqual(MIN);
  });
});
