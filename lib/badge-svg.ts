export interface BadgePalette {
  accent: string;
  softBg: string;
}

export interface BadgeSvgSpec {
  svg: string;
  width: number;
  height: number;
  pillX: number;
  pillWidth: number;
  label: string;
  safeDomain: string;
  score: number;
  estimatedLabelWidth: number;
  labelPaddingLeft: number;
  labelPillGap: number;
  accent: string;
  softBg: string;
}

const MAX_DOMAIN_LENGTH = 48;
const DEFAULT_SCORE = 84;
const BADGE_HEIGHT = 28;
const LABEL_PADDING_LEFT = 12;
const LABEL_PILL_GAP = 14;
const PILL_WIDTH = 70;
const PILL_RIGHT_INSET = 1;
const MIN_BADGE_WIDTH = 220;

export function stripAsciiControlChars(value: string): string {
  let result = '';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code >= 0x20 && code !== 0x7f) {
      result += value[i];
    }
  }
  return result;
}

export function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function sanitizeBadgeDomain(rawDomain: string): string {
  const cleaned = stripAsciiControlChars(rawDomain).trim();
  const capped = cleaned.slice(0, MAX_DOMAIN_LENGTH);
  return capped.length > 0 ? capped : 'unknown';
}

export function clampBadgeScore(rawScore: string | number | null | undefined): number {
  const parsed =
    typeof rawScore === 'number'
      ? Math.trunc(rawScore)
      : Number.parseInt(rawScore ?? String(DEFAULT_SCORE), 10);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_SCORE;
  }
  return Math.max(0, Math.min(100, parsed));
}

export function getBadgePalette(score: number): BadgePalette {
  if (score >= 80) {
    return { accent: '#059669', softBg: '#ECFDF5' };
  }
  if (score >= 55) {
    return { accent: '#D97706', softBg: '#FFFBEB' };
  }
  return { accent: '#DC2626', softBg: '#FEF2F2' };
}

export function estimateTextWidthPx(text: string): number {
  let total = 0;
  for (const ch of text) {
    if (ch === ' ') {
      total += 3.8;
    } else if (ch === '·') {
      total += 4.2;
    } else if ('ilIj1.,:;\'|!'.includes(ch)) {
      total += 4.0;
    } else if ('MWGOQ@%#&'.includes(ch)) {
      total += 9.4;
    } else if (ch >= 'A' && ch <= 'Z') {
      total += 7.8;
    } else if ('mw'.includes(ch)) {
      total += 8.6;
    } else {
      total += 6.7;
    }
  }
  return Math.ceil(total);
}

export function buildBadgeSvgSpec(
  rawDomain: string,
  rawScore?: string | number | null
): BadgeSvgSpec {
  const safeDomain = sanitizeBadgeDomain(rawDomain);
  const score = clampBadgeScore(rawScore);
  const { accent, softBg } = getBadgePalette(score);

  const plainLabel = `AI Gravity · ${safeDomain}`;
  const escapedLabel = escapeXml(plainLabel);
  const value = `${score}/100`;

  const estimatedLabelWidth = estimateTextWidthPx(plainLabel);
  const computedWidth =
    LABEL_PADDING_LEFT + estimatedLabelWidth + LABEL_PILL_GAP + PILL_WIDTH + PILL_RIGHT_INSET;
  const width = Math.max(MIN_BADGE_WIDTH, computedWidth);
  const pillX = width - PILL_WIDTH - PILL_RIGHT_INSET;
  const pillCenterX = pillX + PILL_WIDTH / 2;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${BADGE_HEIGHT}" viewBox="0 0 ${width} ${BADGE_HEIGHT}" role="img" aria-label="${escapedLabel}: ${value}">
  <rect x="0.5" y="0.5" width="${width - 1}" height="${BADGE_HEIGHT - 1}" rx="6" fill="#FFFFFF" stroke="#E5E7EB"/>
  <rect x="${pillX}" y="1" width="${PILL_WIDTH}" height="${BADGE_HEIGHT - 2}" rx="5" fill="${softBg}"/>
  <text x="${LABEL_PADDING_LEFT}" y="18" font-family="ui-sans-serif, system-ui, -apple-system, sans-serif" font-size="11.5" font-weight="500" fill="#0F172A">${escapedLabel}</text>
  <text x="${pillCenterX}" y="18" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, monospace" font-size="11.5" font-weight="600" fill="${accent}">${value}</text>
</svg>`;

  return {
    svg,
    width,
    height: BADGE_HEIGHT,
    pillX,
    pillWidth: PILL_WIDTH,
    label: plainLabel,
    safeDomain,
    score,
    estimatedLabelWidth,
    labelPaddingLeft: LABEL_PADDING_LEFT,
    labelPillGap: LABEL_PILL_GAP,
    accent,
    softBg,
  };
}

export function renderBadgeSvg(rawDomain: string, rawScore?: string | number | null): string {
  return buildBadgeSvgSpec(rawDomain, rawScore).svg;
}
