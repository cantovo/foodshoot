/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import {
  getAllergenLabel,
  getCategoryLabel,
  getDietaryTagLabel,
  Language,
  TEXT,
} from '../i18n/translations';
import { CATEGORY_SORT_ORDER } from '../components/MenuBadges';
import { BeveragePairing, NutritionEstimate } from '../services/googleSheets';
import {
  applyWatermarkToDataUrl,
  isWatermarkActive,
  WatermarkSettings,
} from './watermark';

export type BrochurePaperSize = 'a4' | 'letter';
export type BrochureTheme = 'classic' | 'modern' | 'noir';

export interface BrochureDish {
  id: string;
  name: string;
  description: string;
  price?: string;
  category?: string;
  dietaryTags?: string[];
  allergens?: string[];
  spiceLevel?: number;
  ingredients?: string[];
  nutrition?: NutritionEstimate;
  pairing?: BeveragePairing;
  imageUrl?: string;
}

export interface PdfBrochureOptions {
  restaurantName: string;
  subtitle: string;
  paperSize: BrochurePaperSize;
  theme: BrochureTheme;
  includeIngredients: boolean;
  includeBadges: boolean;
  includeNutrition: boolean;
  includePairings: boolean;
  applyWatermark: boolean;
  watermarkSettings: WatermarkSettings;
  includeQrCode?: boolean;
  qrCodeUrl?: string;
}

export interface BrochureLinkArea {
  pageIndex: number;
  xMm: number;
  yMm: number;
  wMm: number;
  hMm: number;
  url: string;
}

export interface BrochureQrPlacement {
  pageIndex: number;
  xMm: number;
  yMm: number;
  sizeMm: number;
  url: string;
}

export interface RenderedBrochure {
  pageDataUrls: string[];
  pageCount: number;
  paperSize: BrochurePaperSize;
  widthMm: number;
  heightMm: number;
  widthPx: number;
  heightPx: number;
  hasQrCode: boolean;
  qrCodeUrl: string;
  linkAreas?: BrochureLinkArea[];
  qrPlacements?: BrochureQrPlacement[];
}

interface ThemePalette {
  pageBg: string;
  mastheadBg: string;
  mastheadText: string;
  mastheadSubtext: string;
  mastheadAccent: string;
  mastheadBorder: string;
  cardBg: string;
  cardBorder: string;
  photoBg: string;
  primaryText: string;
  secondaryText: string;
  mutedText: string;
  sectionText: string;
  sectionRule: string;
  priceBg: string;
  priceText: string;
  pairingBg: string;
  pairingBorder: string;
  pairingAccent: string;
  nutritionBg: string;
  nutritionBorder: string;
  serifHeading: boolean;
}

const THEME_PALETTES: Record<BrochureTheme, ThemePalette> = {
  classic: {
    pageBg: '#FAF7F0',
    mastheadBg: '#1F1B17',
    mastheadText: '#FAF7F0',
    mastheadSubtext: '#D8CFC2',
    mastheadAccent: '#C9A462',
    mastheadBorder: '#C9A462',
    cardBg: '#FFFFFF',
    cardBorder: '#E7DFCE',
    photoBg: '#F1ECE1',
    primaryText: '#1F1B17',
    secondaryText: '#575049',
    mutedText: '#7D7469',
    sectionText: '#1F1B17',
    sectionRule: '#C9A462',
    priceBg: '#1F1B17',
    priceText: '#FAF7F0',
    pairingBg: '#FCF5F5',
    pairingBorder: '#EAD2D6',
    pairingAccent: '#881337',
    nutritionBg: '#F7F4EC',
    nutritionBorder: '#E5DEC9',
    serifHeading: true,
  },
  modern: {
    pageBg: '#FFFFFF',
    mastheadBg: '#FFFFFF',
    mastheadText: '#18181B',
    mastheadSubtext: '#52525B',
    mastheadAccent: '#18181B',
    mastheadBorder: '#18181B',
    cardBg: '#FAFAFA',
    cardBorder: '#E4E4E7',
    photoBg: '#F4F4F5',
    primaryText: '#18181B',
    secondaryText: '#52525B',
    mutedText: '#71717A',
    sectionText: '#18181B',
    sectionRule: '#D4D4D8',
    priceBg: '#18181B',
    priceText: '#FFFFFF',
    pairingBg: '#FFF1F2',
    pairingBorder: '#FECDD3',
    pairingAccent: '#9F1239',
    nutritionBg: '#FFFFFF',
    nutritionBorder: '#E4E4E7',
    serifHeading: false,
  },
  noir: {
    pageBg: '#F5F3EF',
    mastheadBg: '#121110',
    mastheadText: '#F8F5EE',
    mastheadSubtext: '#C9C0B1',
    mastheadAccent: '#D4AF6A',
    mastheadBorder: '#D4AF6A',
    cardBg: '#FFFFFF',
    cardBorder: '#D6D0C4',
    photoBg: '#1C1917',
    primaryText: '#18181B',
    secondaryText: '#44403C',
    mutedText: '#78716C',
    sectionText: '#121110',
    sectionRule: '#B6914D',
    priceBg: '#121110',
    priceText: '#F5E7C8',
    pairingBg: '#FAF4F4',
    pairingBorder: '#E5C9CE',
    pairingAccent: '#7F1D1D',
    nutritionBg: '#F5F4F1',
    nutritionBorder: '#DFD9CE',
    serifHeading: true,
  },
};

const SANS_FONT =
  '"Inter", "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", system-ui, sans-serif';
const SERIF_FONT =
  'Georgia, "Noto Serif SC", "Songti SC", "STSong", "PingFang SC", "Microsoft YaHei", serif';

interface PillChip {
  text: string;
  bg: string;
  border: string;
  textColor: string;
}

interface MeasuredCardLayout {
  dish: BrochureDish;
  image: HTMLImageElement | null;
  height: number;
  titleLines: string[];
  descLines: string[];
  pills: PillChip[];
  pillRowHeight: number;
  ingredientsLines: string[];
  nutritionText: string;
  pairingPrimaryLines: string[];
  pairingRationaleLines: string[];
  pairingBoxHeight: number;
}

type LayoutBlock =
  | { type: 'section'; title: string; count: number; height: number }
  | { type: 'dish'; layout: MeasuredCardLayout; height: number };

function getPaperDimensions(paperSize: BrochurePaperSize) {
  if (paperSize === 'letter') {
    return {
      widthPx: 1275,
      heightPx: 1650,
      widthMm: 215.9,
      heightMm: 279.4,
    };
  }
  return {
    widthPx: 1240,
    heightPx: 1754,
    widthMm: 210,
    heightMm: 297,
  };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load brochure image'));
    img.src = src;
  });
}

function getSafeClickableUrl(raw?: string): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(trimmed)
      ? `https://${trimmed}`
      : trimmed;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

interface QrMatrix {
  size: number;
  get: (row: number, col: number) => number;
}

function createBrochureQrMatrix(url?: string): QrMatrix | null {
  const trimmed = url?.trim();
  if (!trimmed) return null;
  try {
    const qr = QRCode.create(trimmed, { errorCorrectionLevel: 'M' });
    if (!qr?.modules || qr.modules.size <= 0) return null;
    return qr.modules;
  } catch (err) {
    console.error('Failed to generate brochure QR matrix:', err);
    return null;
  }
}

function drawQrMatrix(
  ctx: CanvasRenderingContext2D,
  matrix: QrMatrix,
  x: number,
  y: number,
  size: number
) {
  const quiet = 2;
  const totalModules = matrix.size + quiet * 2;
  const cell = size / totalModules;

  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(x, y, size, size);

  ctx.fillStyle = '#111111';
  for (let row = 0; row < matrix.size; row++) {
    for (let col = 0; col < matrix.size; col++) {
      if (matrix.get(row, col)) {
        const px = Math.floor(x + (col + quiet) * cell);
        const py = Math.floor(y + (row + quiet) * cell);
        const pw = Math.ceil(x + (col + quiet + 1) * cell) - px;
        const ph = Math.ceil(y + (row + quiet + 1) * cell) - py;
        ctx.fillRect(px, py, Math.max(1, pw), Math.max(1, ph));
      }
    }
  }
  ctx.restore();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  radius: number
) {
  const iw = img.naturalWidth || img.width || dw;
  const ih = img.naturalHeight || img.height || dh;
  const targetRatio = dw / dh;
  const imgRatio = iw / ih;

  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;

  if (imgRatio > targetRatio) {
    sw = ih * targetRatio;
    sx = (iw - sw) / 2;
  } else if (imgRatio < targetRatio) {
    sh = iw / targetRatio;
    sy = (ih - sh) / 2;
  }

  ctx.save();
  drawRoundedRect(ctx, dx, dy, dw, dh, radius);
  ctx.clip();
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  ctx.restore();
}

/**
 * CJK-aware text wrapping so English words keep whole-word boundaries
 * while Chinese/long tokens wrap cleanly within maxWidth.
 */
function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines?: number
): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];

  const lines: string[] = [];
  let currentLine = '';

  // Tokenize into spaces, CJK single chars, or Latin word chunks
  const tokens = normalized.match(/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]|[^\s\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]+|\s+/g) || [normalized];

  const pushLineWithOverflowCheck = (nextLine: string) => {
    lines.push(nextLine.trimEnd());
  };

  for (const token of tokens) {
    if (/^\s+$/.test(token) && currentLine === '') continue;

    const candidate = currentLine + token;
    if (ctx.measureText(candidate).width <= maxWidth) {
      currentLine = candidate;
      continue;
    }

    if (currentLine.trim().length > 0) {
      pushLineWithOverflowCheck(currentLine);
      currentLine = '';
      if (maxLines && lines.length >= maxLines) break;
    }

    const trimmedToken = token.trimStart();
    if (!trimmedToken) continue;

    if (ctx.measureText(trimmedToken).width <= maxWidth) {
      currentLine = trimmedToken;
    } else {
      // Very long single Latin word/URL: split by character
      let chunk = '';
      for (const ch of trimmedToken) {
        if (ctx.measureText(chunk + ch).width <= maxWidth) {
          chunk += ch;
        } else {
          if (chunk) {
            pushLineWithOverflowCheck(chunk);
            if (maxLines && lines.length >= maxLines) {
              chunk = '';
              break;
            }
          }
          chunk = ch;
        }
      }
      currentLine = chunk;
      if (maxLines && lines.length >= maxLines) break;
    }
  }

  if (currentLine.trim().length > 0 && (!maxLines || lines.length < maxLines)) {
    pushLineWithOverflowCheck(currentLine);
  }

  if (maxLines && lines.length >= maxLines) {
    const joined = lines.join('');
    if (joined.length < normalized.replace(/\s+/g, '').length) {
      let last = lines[maxLines - 1];
      while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
        last = last.slice(0, -1);
      }
      lines[maxLines - 1] = `${last.trimEnd()}…`;
    }
    return lines.slice(0, maxLines);
  }

  return lines;
}

function buildDishPills(dish: BrochureDish, lang: Language): PillChip[] {
  const t = TEXT[lang];
  const pills: PillChip[] = [];

  if (dish.dietaryTags && dish.dietaryTags.length > 0) {
    for (const tag of dish.dietaryTags) {
      const label = getDietaryTagLabel(tag, lang);
      if (tag === 'Spicy') {
        pills.push({
          text: label,
          bg: '#FEF2F2',
          border: '#FECACA',
          textColor: '#991B1B',
        });
      } else {
        pills.push({
          text: label,
          bg: '#ECFDF5',
          border: '#A7F3D0',
          textColor: '#065F46',
        });
      }
    }
  }

  if (dish.spiceLevel && dish.spiceLevel >= 1) {
    pills.push({
      text: `${'🌶'.repeat(Math.min(5, dish.spiceLevel))} ${t.pdfBrochure.spiceLabel(dish.spiceLevel)}`,
      bg: '#FEF2F2',
      border: '#FECACA',
      textColor: '#B91C1C',
    });
  }

  if (dish.allergens && dish.allergens.length > 0) {
    const allergenList = dish.allergens.map((a) => getAllergenLabel(a, lang)).join(' · ');
    pills.push({
      text: `⚠ ${t.allergensLabel}: ${allergenList}`,
      bg: '#FFFBEB',
      border: '#FDE68A',
      textColor: '#92400E',
    });
  }

  return pills;
}

function measurePillRowsHeight(
  ctx: CanvasRenderingContext2D,
  pills: PillChip[],
  maxWidth: number
): number {
  if (pills.length === 0) return 0;
  ctx.font = `600 13.5px ${SANS_FONT}`;
  const pillH = 26;
  const gapX = 8;
  const gapY = 7;

  let cursorX = 0;
  let rows = 1;

  for (const pill of pills) {
    const pillW = Math.min(maxWidth, Math.ceil(ctx.measureText(pill.text).width) + 20);
    if (cursorX > 0 && cursorX + pillW > maxWidth) {
      rows++;
      cursorX = 0;
    }
    cursorX += pillW + gapX;
  }

  return rows * pillH + (rows - 1) * gapY;
}

function drawPillRows(
  ctx: CanvasRenderingContext2D,
  pills: PillChip[],
  startX: number,
  startY: number,
  maxWidth: number
): number {
  if (pills.length === 0) return 0;
  ctx.font = `600 13.5px ${SANS_FONT}`;
  const pillH = 26;
  const gapX = 8;
  const gapY = 7;

  let cursorX = startX;
  let cursorY = startY;

  for (const pill of pills) {
    let label = pill.text;
    let pillW = Math.ceil(ctx.measureText(label).width) + 20;
    if (pillW > maxWidth) {
      while (label.length > 2 && ctx.measureText(`${label}…`).width + 20 > maxWidth) {
        label = label.slice(0, -1);
      }
      label = `${label}…`;
      pillW = maxWidth;
    }

    if (cursorX > startX && cursorX + pillW > startX + maxWidth) {
      cursorX = startX;
      cursorY += pillH + gapY;
    }

    drawRoundedRect(ctx, cursorX, cursorY, pillW, pillH, 13);
    ctx.fillStyle = pill.bg;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = pill.border;
    ctx.stroke();

    ctx.fillStyle = pill.textColor;
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cursorX + 10, cursorY + pillH / 2 + 0.5);

    cursorX += pillW + gapX;
  }

  return cursorY + pillH - startY;
}

function groupDishesBySection(dishes: BrochureDish[]): Array<{ category: string; items: BrochureDish[] }> {
  const groups = new Map<string, BrochureDish[]>();
  for (const dish of dishes) {
    const cat = dish.category?.trim() || 'Entrees';
    const existing = groups.get(cat);
    if (existing) {
      existing.push(dish);
    } else {
      groups.set(cat, [dish]);
    }
  }

  return Array.from(groups.entries())
    .sort(([a], [b]) => {
      const idxA = CATEGORY_SORT_ORDER[a];
      const idxB = CATEGORY_SORT_ORDER[b];
      if (idxA !== undefined && idxB !== undefined) return idxA - idxB;
      if (idxA !== undefined) return -1;
      if (idxB !== undefined) return 1;
      return a.localeCompare(b);
    })
    .map(([category, items]) => ({ category, items }));
}

function measureDishCard(
  ctx: CanvasRenderingContext2D,
  dish: BrochureDish,
  image: HTMLImageElement | null,
  cardWidth: number,
  options: PdfBrochureOptions,
  palette: ThemePalette,
  lang: Language
): MeasuredCardLayout {
  const t = TEXT[lang];
  const pad = 22;
  const photoSize = 236;
  const gap = 24;
  const textColWidth = cardWidth - pad * 2 - photoSize - gap;

  const headingFontFamily = palette.serifHeading ? SERIF_FONT : SANS_FONT;

  // Reserve price badge space on first row
  let priceReserve = 0;
  if (dish.price && dish.price.trim()) {
    ctx.font = `700 17px ${SANS_FONT}`;
    priceReserve = Math.ceil(ctx.measureText(dish.price.trim()).width) + 34;
  }

  ctx.font = `700 25px ${headingFontFamily}`;
  const titleLines = wrapCanvasText(
    ctx,
    dish.name,
    Math.max(180, textColWidth - priceReserve),
    2
  );

  let y = pad;
  y += Math.max(30, titleLines.length * 31) + 8;

  ctx.font = `400 16.5px ${SANS_FONT}`;
  const descLines = wrapCanvasText(ctx, dish.description || '', textColWidth, 4);
  if (descLines.length > 0) {
    y += descLines.length * 23 + 10;
  }

  const pills = options.includeBadges ? buildDishPills(dish, lang) : [];
  const pillRowHeight = measurePillRowsHeight(ctx, pills, textColWidth);
  if (pillRowHeight > 0) {
    y += pillRowHeight + 10;
  }

  let ingredientsLines: string[] = [];
  if (options.includeIngredients && dish.ingredients && dish.ingredients.length > 0) {
    ctx.font = `500 14.5px ${SANS_FONT}`;
    const ingString = `${t.ingredientsLabel}: ${dish.ingredients.join(', ')}`;
    ingredientsLines = wrapCanvasText(ctx, ingString, textColWidth, 2);
    if (ingredientsLines.length > 0) {
      y += ingredientsLines.length * 20 + 8;
    }
  }

  let nutritionText = '';
  if (options.includeNutrition && dish.nutrition) {
    const n = dish.nutrition;
    nutritionText = `${t.nutritionKcal(n.calories)}  ·  ${t.nutritionProtein(n.proteinG)}  ·  ${t.nutritionCarbs(n.carbsG)}  ·  ${t.nutritionFats(n.fatG)}`;
    y += 30 + 8;
  }

  let pairingPrimaryLines: string[] = [];
  let pairingRationaleLines: string[] = [];
  let pairingBoxHeight = 0;
  if (
    options.includePairings &&
    dish.pairing &&
    (dish.pairing.wine || dish.pairing.nonAlcoholic)
  ) {
    const pairParts: string[] = [];
    if (dish.pairing.wine) {
      pairParts.push(`🍷 ${t.winePairingLabel}: ${dish.pairing.wine}`);
    }
    if (dish.pairing.nonAlcoholic) {
      pairParts.push(`🥂 ${t.nonAlcoholicPairingLabel}: ${dish.pairing.nonAlcoholic}`);
    }
    const innerWidth = textColWidth - 24;
    ctx.font = `600 14px ${SANS_FONT}`;
    pairingPrimaryLines = wrapCanvasText(ctx, pairParts.join('   •   '), innerWidth, 2);
    if (dish.pairing.rationale) {
      ctx.font = `italic 13.5px ${SANS_FONT}`;
      pairingRationaleLines = wrapCanvasText(ctx, dish.pairing.rationale, innerWidth, 2);
    }
    pairingBoxHeight =
      18 +
      pairingPrimaryLines.length * 19 +
      (pairingRationaleLines.length > 0 ? 4 + pairingRationaleLines.length * 18 : 0);
    y += pairingBoxHeight + 6;
  }

  const height = Math.max(photoSize + pad * 2, y + pad - 4);

  return {
    dish,
    image,
    height,
    titleLines,
    descLines,
    pills,
    pillRowHeight,
    ingredientsLines,
    nutritionText,
    pairingPrimaryLines,
    pairingRationaleLines,
    pairingBoxHeight,
  };
}

function drawDishCard(
  ctx: CanvasRenderingContext2D,
  layout: MeasuredCardLayout,
  x: number,
  y: number,
  cardWidth: number,
  palette: ThemePalette,
  lang: Language
) {
  const t = TEXT[lang];
  const { dish, image, height } = layout;
  const pad = 22;
  const photoSize = 236;
  const gap = 24;
  const textX = x + pad + photoSize + gap;
  const textColWidth = cardWidth - pad * 2 - photoSize - gap;
  const headingFontFamily = palette.serifHeading ? SERIF_FONT : SANS_FONT;

  // Card background & border
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.045)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;
  drawRoundedRect(ctx, x, y, cardWidth, height, 18);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.restore();

  drawRoundedRect(ctx, x, y, cardWidth, height, 18);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = palette.cardBorder;
  ctx.stroke();

  // Photo box (vertically centered when card grows tall)
  const photoX = x + pad;
  const photoY = y + Math.round((height - photoSize) / 2);

  if (image) {
    drawCoverImage(ctx, image, photoX, photoY, photoSize, photoSize, 14);
    drawRoundedRect(ctx, photoX, photoY, photoSize, photoSize, 14);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(0,0,0,0.08)';
    ctx.stroke();
  } else {
    drawRoundedRect(ctx, photoX, photoY, photoSize, photoSize, 14);
    ctx.fillStyle = palette.photoBg;
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();

    // Minimalist plate circle inside placeholder
    ctx.beginPath();
    ctx.arc(photoX + photoSize / 2, photoY + photoSize / 2 - 12, 34, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.mutedText;
    ctx.globalAlpha = 0.4;
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.fillStyle = palette.mutedText;
    ctx.font = `600 13px ${SANS_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t.pdfBrochure.noPhotoLabel, photoX + photoSize / 2, photoY + photoSize / 2 + 38);
    ctx.textAlign = 'left';
  }

  let cursorY = y + pad;

  // Price badge (top-right)
  if (dish.price && dish.price.trim()) {
    const priceText = dish.price.trim();
    ctx.font = `700 17px ${SANS_FONT}`;
    const priceW = Math.ceil(ctx.measureText(priceText).width) + 24;
    const priceH = 30;
    const priceX = x + cardWidth - pad - priceW;
    const priceY = cursorY;

    drawRoundedRect(ctx, priceX, priceY, priceW, priceH, 15);
    ctx.fillStyle = palette.priceBg;
    ctx.fill();

    ctx.fillStyle = palette.priceText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(priceText, priceX + priceW / 2, priceY + priceH / 2 + 0.5);
    ctx.textAlign = 'left';
  }

  // Dish title
  ctx.fillStyle = palette.primaryText;
  ctx.font = `700 25px ${headingFontFamily}`;
  ctx.textBaseline = 'top';
  for (let i = 0; i < layout.titleLines.length; i++) {
    ctx.fillText(layout.titleLines[i], textX, cursorY + i * 31);
  }
  cursorY += Math.max(30, layout.titleLines.length * 31) + 8;

  // Description
  if (layout.descLines.length > 0) {
    ctx.fillStyle = palette.secondaryText;
    ctx.font = `400 16.5px ${SANS_FONT}`;
    ctx.textBaseline = 'top';
    for (let i = 0; i < layout.descLines.length; i++) {
      ctx.fillText(layout.descLines[i], textX, cursorY + i * 23);
    }
    cursorY += layout.descLines.length * 23 + 10;
  }

  // Badges (dietary, spice, allergens)
  if (layout.pills.length > 0) {
    const drawnH = drawPillRows(ctx, layout.pills, textX, cursorY, textColWidth);
    cursorY += drawnH + 10;
  }

  // Ingredients
  if (layout.ingredientsLines.length > 0) {
    ctx.fillStyle = palette.mutedText;
    ctx.font = `500 14.5px ${SANS_FONT}`;
    ctx.textBaseline = 'top';
    for (let i = 0; i < layout.ingredientsLines.length; i++) {
      ctx.fillText(layout.ingredientsLines[i], textX, cursorY + i * 20);
    }
    cursorY += layout.ingredientsLines.length * 20 + 8;
  }

  // Nutrition summary pill
  if (layout.nutritionText) {
    ctx.font = `600 13.5px ${SANS_FONT}`;
    const nutW = Math.min(textColWidth, Math.ceil(ctx.measureText(layout.nutritionText).width) + 22);
    const nutH = 26;
    drawRoundedRect(ctx, textX, cursorY, nutW, nutH, 8);
    ctx.fillStyle = palette.nutritionBg;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = palette.nutritionBorder;
    ctx.stroke();

    ctx.fillStyle = palette.secondaryText;
    ctx.textBaseline = 'middle';
    ctx.fillText(layout.nutritionText, textX + 11, cursorY + nutH / 2 + 0.5);
    cursorY += 30 + 8;
  }

  // Wine & beverage pairing callout
  if (layout.pairingBoxHeight > 0) {
    drawRoundedRect(ctx, textX, cursorY, textColWidth, layout.pairingBoxHeight, 10);
    ctx.fillStyle = palette.pairingBg;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = palette.pairingBorder;
    ctx.stroke();

    let pairY = cursorY + 9;
    ctx.fillStyle = palette.pairingAccent;
    ctx.font = `600 14px ${SANS_FONT}`;
    ctx.textBaseline = 'top';
    for (let i = 0; i < layout.pairingPrimaryLines.length; i++) {
      ctx.fillText(layout.pairingPrimaryLines[i], textX + 12, pairY + i * 19);
    }
    pairY += layout.pairingPrimaryLines.length * 19;

    if (layout.pairingRationaleLines.length > 0) {
      pairY += 4;
      ctx.fillStyle = palette.secondaryText;
      ctx.font = `italic 13.5px ${SANS_FONT}`;
      for (let i = 0; i < layout.pairingRationaleLines.length; i++) {
        ctx.fillText(layout.pairingRationaleLines[i], textX + 12, pairY + i * 18);
      }
    }
  }
}

function getMastheadHeight(hasLogo: boolean, hasQr: boolean): number {
  if (hasQr) {
    return hasLogo ? 248 : 228;
  }
  return hasLogo ? 236 : 210;
}

function drawMasthead(
  ctx: CanvasRenderingContext2D,
  widthPx: number,
  marginX: number,
  options: PdfBrochureOptions,
  palette: ThemePalette,
  logoImage: HTMLImageElement | null,
  qrMatrix: QrMatrix | null,
  dishCount: number,
  photoCount: number,
  lang: Language
): {
  nextY: number;
  qrRectPx?: { x: number; y: number; w: number; h: number };
  qrCodeBoxPx?: { x: number; y: number; size: number };
} {
  const t = TEXT[lang];
  const headingFont = palette.serifHeading ? SERIF_FONT : SANS_FONT;
  const mastheadTop = 44;
  const mastheadW = widthPx - marginX * 2;
  const mastheadH = getMastheadHeight(Boolean(logoImage), Boolean(qrMatrix));

  drawRoundedRect(ctx, marginX, mastheadTop, mastheadW, mastheadH, 20);
  ctx.fillStyle = palette.mastheadBg;
  ctx.fill();

  ctx.lineWidth = 2;
  ctx.strokeStyle = palette.mastheadBorder;
  ctx.stroke();

  // Inner double border accent for classic / noir
  if (options.theme !== 'modern') {
    drawRoundedRect(ctx, marginX + 8, mastheadTop + 8, mastheadW - 16, mastheadH - 16, 14);
    ctx.lineWidth = 1;
    ctx.strokeStyle = palette.mastheadAccent;
    ctx.globalAlpha = 0.45;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  const titleText = options.restaurantName.trim() || t.qrModal.defaultRestaurantName;
  const subText = options.subtitle.trim() || t.qrModal.defaultSubtitle;
  const dateStr = new Date().toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const statsText = `${t.qrModal.statsSummary(dishCount, photoCount)}  •  ${dateStr}`;

  if (qrMatrix) {
    // Editorial two-column masthead: brand info on left, crisp scannable QR card on right
    const qrCardW = 176;
    const qrCardH = mastheadH - 32;
    const qrCardX = marginX + mastheadW - qrCardW - 22;
    const qrCardY = mastheadTop + Math.round((mastheadH - qrCardH) / 2);

    drawRoundedRect(ctx, qrCardX, qrCardY, qrCardW, qrCardH, 14);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = options.theme === 'modern' ? '#E4E4E7' : palette.mastheadAccent;
    ctx.globalAlpha = options.theme === 'modern' ? 1 : 0.6;
    ctx.stroke();
    ctx.globalAlpha = 1;

    const qrSize = 136;
    const qrX = qrCardX + Math.round((qrCardW - qrSize) / 2);
    const qrY = qrCardY + 10;

    drawQrMatrix(ctx, qrMatrix, qrX, qrY, qrSize);

    const qrCenterX = qrCardX + qrCardW / 2;
    const labelY = qrY + qrSize + 8;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#18181B';
    ctx.font = `700 12.5px ${SANS_FONT}`;
    ctx.fillText(t.pdfBrochure.qrScanLabel, qrCenterX, labelY);

    ctx.fillStyle = '#71717A';
    ctx.font = `500 10.5px ${SANS_FONT}`;
    ctx.fillText(t.pdfBrochure.qrScanHint, qrCenterX, labelY + 18);

    // Left text column
    const textLeftX = marginX + 36;
    const textMaxW = qrCardX - textLeftX - 28;
    let cursorY = mastheadTop + (logoImage ? 24 : 32);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    if (logoImage) {
      const maxLogoH = 40;
      const aspect = (logoImage.naturalWidth || 1) / Math.max(1, logoImage.naturalHeight || 1);
      const drawH = maxLogoH;
      const drawW = Math.min(120, Math.round(drawH * aspect));
      ctx.drawImage(logoImage, textLeftX, cursorY, drawW, drawH);
      cursorY += drawH + 12;
    }

    ctx.fillStyle = palette.mastheadAccent;
    ctx.font = `700 12.5px ${SANS_FONT}`;
    ctx.fillText(t.pdfBrochure.coverKicker, textLeftX, cursorY);
    cursorY += 24;

    ctx.fillStyle = palette.mastheadText;
    ctx.font = `700 ${logoImage ? 38 : 40}px ${headingFont}`;
    const fittedTitleLines = wrapCanvasText(ctx, titleText, textMaxW, 1);
    ctx.fillText(fittedTitleLines[0] || titleText, textLeftX, cursorY);
    cursorY += logoImage ? 48 : 52;

    ctx.fillStyle = palette.mastheadSubtext;
    ctx.font = `italic 17.5px ${headingFont}`;
    const fittedSubLines = wrapCanvasText(ctx, subText, textMaxW, 1);
    ctx.fillText(fittedSubLines[0] || subText, textLeftX, cursorY);
    cursorY += 32;

    ctx.fillStyle = palette.mastheadSubtext;
    ctx.font = `600 13.5px ${SANS_FONT}`;
    ctx.fillText(statsText, textLeftX, cursorY);

    return {
      nextY: mastheadTop + mastheadH + 28,
      qrRectPx: { x: qrCardX, y: qrCardY, w: qrCardW, h: qrCardH },
      qrCodeBoxPx: { x: qrX, y: qrY, size: qrSize },
    };
  }

  const centerX = widthPx / 2;
  let cursorY = mastheadTop + 26;

  if (logoImage) {
    const maxLogoH = 44;
    const aspect = (logoImage.naturalWidth || 1) / Math.max(1, logoImage.naturalHeight || 1);
    const drawH = maxLogoH;
    const drawW = Math.min(120, Math.round(drawH * aspect));
    ctx.drawImage(logoImage, centerX - drawW / 2, cursorY, drawW, drawH);
    cursorY += drawH + 10;
  } else {
    cursorY += 4;
  }

  // Kicker
  ctx.fillStyle = palette.mastheadAccent;
  ctx.font = `700 12.5px ${SANS_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(t.pdfBrochure.coverKicker, centerX, cursorY);
  cursorY += 24;

  // Restaurant Name
  ctx.fillStyle = palette.mastheadText;
  ctx.font = `700 42px ${headingFont}`;
  const fittedTitleLines = wrapCanvasText(ctx, titleText, mastheadW - 80, 1);
  ctx.fillText(fittedTitleLines[0] || titleText, centerX, cursorY);
  cursorY += 52;

  // Subtitle
  ctx.fillStyle = palette.mastheadSubtext;
  ctx.font = `italic 18px ${headingFont}`;
  const fittedSubLines = wrapCanvasText(ctx, subText, mastheadW - 100, 1);
  ctx.fillText(fittedSubLines[0] || subText, centerX, cursorY);
  cursorY += 34;

  // Metadata summary line
  ctx.fillStyle = palette.mastheadSubtext;
  ctx.font = `600 13.5px ${SANS_FONT}`;
  ctx.fillText(statsText, centerX, cursorY);

  ctx.textAlign = 'left';
  return { nextY: mastheadTop + mastheadH + 28 };
}

const CLOSING_QR_BANNER_HEIGHT = 152;

function drawClosingQrBanner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  qrMatrix: QrMatrix,
  qrUrl: string,
  palette: ThemePalette,
  lang: Language
): {
  linkRectPx: { x: number; y: number; w: number; h: number };
  qrCodeBoxPx: { x: number; y: number; size: number };
} {
  const t = TEXT[lang];
  const headingFont = palette.serifHeading ? SERIF_FONT : SANS_FONT;
  const h = CLOSING_QR_BANNER_HEIGHT;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.04)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 2;
  drawRoundedRect(ctx, x, y, width, h, 18);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.restore();

  drawRoundedRect(ctx, x, y, width, h, 18);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = palette.cardBorder;
  ctx.stroke();

  // Left accent bar
  ctx.save();
  drawRoundedRect(ctx, x, y, width, h, 18);
  ctx.clip();
  ctx.fillStyle = palette.mastheadAccent;
  ctx.fillRect(x, y, 7, h);
  ctx.restore();

  // Right QR frame
  const qrBoxSize = 124;
  const qrBoxX = x + width - qrBoxSize - 18;
  const qrBoxY = y + Math.round((h - qrBoxSize) / 2);

  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 12);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = palette.cardBorder;
  ctx.stroke();

  const qrSize = 110;
  const qrX = qrBoxX + Math.round((qrBoxSize - qrSize) / 2);
  const qrY = qrBoxY + Math.round((qrBoxSize - qrSize) / 2);
  drawQrMatrix(ctx, qrMatrix, qrX, qrY, qrSize);

  // Left text content
  const textX = x + 30;
  const textMaxW = qrBoxX - textX - 24;
  let cursorY = y + 20;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.mastheadAccent;
  ctx.font = `700 11.5px ${SANS_FONT}`;
  ctx.fillText(t.pdfBrochure.qrBannerKicker, textX, cursorY);
  cursorY += 20;

  ctx.fillStyle = palette.primaryText;
  ctx.font = `700 20px ${headingFont}`;
  const titleLines = wrapCanvasText(ctx, t.pdfBrochure.qrBannerTitle, textMaxW, 1);
  ctx.fillText(titleLines[0] || t.pdfBrochure.qrBannerTitle, textX, cursorY);
  cursorY += 28;

  ctx.fillStyle = palette.secondaryText;
  ctx.font = `400 14px ${SANS_FONT}`;
  const descLines = wrapCanvasText(ctx, t.pdfBrochure.qrBannerDesc, textMaxW, 2);
  for (let i = 0; i < descLines.length; i++) {
    ctx.fillText(descLines[i], textX, cursorY + i * 19);
  }
  cursorY += descLines.length * 19 + 8;

  const displayUrl = qrUrl.replace(/^https?:\/\//i, '');
  ctx.fillStyle = palette.mutedText;
  ctx.font = `500 12px monospace`;
  const urlLines = wrapCanvasText(ctx, displayUrl, textMaxW, 1);
  ctx.fillText(urlLines[0] || displayUrl, textX, cursorY);

  return {
    linkRectPx: { x: qrBoxX, y: qrBoxY, w: qrBoxSize, h: qrBoxSize },
    qrCodeBoxPx: { x: qrX, y: qrY, size: qrSize },
  };
}

function drawRunningHeader(
  ctx: CanvasRenderingContext2D,
  widthPx: number,
  marginX: number,
  restaurantName: string,
  sectionHint: string,
  palette: ThemePalette
) {
  const y = 44;
  ctx.fillStyle = palette.mutedText;
  ctx.font = `600 13px ${SANS_FONT}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(restaurantName, marginX, y);

  if (sectionHint) {
    ctx.textAlign = 'right';
    ctx.fillText(sectionHint, widthPx - marginX, y);
  }
  ctx.textAlign = 'left';

  ctx.beginPath();
  ctx.moveTo(marginX, 66);
  ctx.lineTo(widthPx - marginX, 66);
  ctx.lineWidth = 1;
  ctx.strokeStyle = palette.cardBorder;
  ctx.stroke();
}

function drawPageFooter(
  ctx: CanvasRenderingContext2D,
  widthPx: number,
  heightPx: number,
  marginX: number,
  restaurantName: string,
  pageNumber: number,
  totalPages: number,
  palette: ThemePalette,
  lang: Language
) {
  const t = TEXT[lang];
  const ruleY = heightPx - 76;
  ctx.beginPath();
  ctx.moveTo(marginX, ruleY);
  ctx.lineTo(widthPx - marginX, ruleY);
  ctx.lineWidth = 1;
  ctx.strokeStyle = palette.cardBorder;
  ctx.stroke();

  const textY = heightPx - 48;
  ctx.fillStyle = palette.mutedText;
  ctx.font = `500 13px ${SANS_FONT}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(restaurantName, marginX, textY);

  ctx.textAlign = 'right';
  ctx.font = `600 13px ${SANS_FONT}`;
  ctx.fillText(t.pdfBrochure.pageOf(pageNumber, totalPages), widthPx - marginX, textY);
  ctx.textAlign = 'left';
}

function drawSectionHeader(
  ctx: CanvasRenderingContext2D,
  title: string,
  count: number,
  x: number,
  y: number,
  width: number,
  palette: ThemePalette,
  lang: Language
) {
  const headingFont = palette.serifHeading ? SERIF_FONT : SANS_FONT;
  const countLabel = TEXT[lang].itemsCount(count);

  ctx.fillStyle = palette.sectionText;
  ctx.font = `700 22px ${headingFont}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(title.toUpperCase(), x, y + 18);

  const titleW = ctx.measureText(title.toUpperCase()).width;

  ctx.fillStyle = palette.mutedText;
  ctx.font = `600 13px ${SANS_FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(countLabel, x + width, y + 18);
  const countW = ctx.measureText(countLabel).width;
  ctx.textAlign = 'left';

  // Decorative hairline bridging title and item count
  const lineStart = x + titleW + 18;
  const lineEnd = x + width - countW - 18;
  if (lineEnd > lineStart + 24) {
    ctx.beginPath();
    ctx.moveTo(lineStart, y + 18);
    ctx.lineTo(lineEnd, y + 18);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = palette.sectionRule;
    ctx.stroke();
  }
}

export async function renderBrochurePages(
  dishes: BrochureDish[],
  options: PdfBrochureOptions,
  lang: Language
): Promise<RenderedBrochure> {
  const t = TEXT[lang];
  const { widthPx, heightPx, widthMm, heightMm } = getPaperDimensions(options.paperSize);
  const palette = THEME_PALETTES[options.theme];
  const marginX = 74;
  const contentWidth = widthPx - marginX * 2;
  const maxContentBottom = heightPx - 98;
  const cardGap = 18;
  const sectionHeaderH = 44;

  // Prepare dish images (optionally watermarked) & optional logo
  const shouldWatermark =
    options.applyWatermark && isWatermarkActive(options.watermarkSettings);

  const effectiveQrUrl = options.includeQrCode ? options.qrCodeUrl?.trim() || '' : '';
  const qrMatrix = createBrochureQrMatrix(effectiveQrUrl);

  const [dishImages, logoImage] = await Promise.all([
    Promise.all(
      dishes.map(async (dish) => {
        if (!dish.imageUrl) return null;
        try {
          const sourceUrl = shouldWatermark
            ? await applyWatermarkToDataUrl(dish.imageUrl, options.watermarkSettings)
            : dish.imageUrl;
          return await loadImage(sourceUrl);
        } catch {
          return null;
        }
      })
    ),
    (async () => {
      if (!options.watermarkSettings.logoDataUrl) return null;
      try {
        return await loadImage(options.watermarkSettings.logoDataUrl);
      } catch {
        return null;
      }
    })(),
  ]);

  const imageByDishId = new Map<string, HTMLImageElement | null>();
  dishes.forEach((dish, idx) => {
    imageByDishId.set(dish.id, dishImages[idx]);
  });

  // Offscreen scratch canvas for accurate text measurement
  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = widthPx;
  measureCanvas.height = heightPx;
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) {
    throw new Error('Canvas 2D context unavailable');
  }

  const sections = groupDishesBySection(dishes);
  const layoutBySection: Array<{
    sectionLabel: string;
    cards: MeasuredCardLayout[];
  }> = sections.map((sec) => ({
    sectionLabel: getCategoryLabel(sec.category, lang),
    cards: sec.items.map((dish) =>
      measureDishCard(
        mCtx,
        dish,
        imageByDishId.get(dish.id) || null,
        contentWidth,
        options,
        palette,
        lang
      )
    ),
  }));

  // Paginate layout blocks with orphan section header protection
  const photoCount = dishes.filter((d) => Boolean(d.imageUrl)).length;
  const restaurantTitle =
    options.restaurantName.trim() || t.qrModal.defaultRestaurantName;

  interface PageSpec {
    isFirst: boolean;
    sectionHint: string;
    blocks: Array<LayoutBlock & { y: number }>;
    endY: number;
  }

  const pages: PageSpec[] = [];
  const firstPageStartY = 44 + getMastheadHeight(Boolean(logoImage), Boolean(qrMatrix)) + 28;
  const nextPageStartY = 92;

  let currentPage: PageSpec = {
    isFirst: true,
    sectionHint: layoutBySection[0]?.sectionLabel || '',
    blocks: [],
    endY: firstPageStartY,
  };
  let cursorY = firstPageStartY;

  const pushNewPage = (hint: string) => {
    currentPage.endY = cursorY;
    pages.push(currentPage);
    currentPage = {
      isFirst: false,
      sectionHint: hint,
      blocks: [],
      endY: nextPageStartY,
    };
    cursorY = nextPageStartY;
  };

  for (const sec of layoutBySection) {
    const firstCardH = sec.cards[0]?.height || 0;
    const minSectionSpace = sectionHeaderH + 8 + firstCardH;

    if (
      currentPage.blocks.length > 0 &&
      cursorY + minSectionSpace > maxContentBottom
    ) {
      pushNewPage(sec.sectionLabel);
    } else if (cursorY > nextPageStartY && currentPage.blocks.length > 0) {
      cursorY += 10;
    }

    currentPage.blocks.push({
      type: 'section',
      title: sec.sectionLabel,
      count: sec.cards.length,
      height: sectionHeaderH,
      y: cursorY,
    });
    cursorY += sectionHeaderH + 8;

    for (const card of sec.cards) {
      if (
        currentPage.blocks.length > 0 &&
        cursorY + card.height > maxContentBottom
      ) {
        pushNewPage(sec.sectionLabel);
      }

      currentPage.blocks.push({
        type: 'dish',
        layout: card,
        height: card.height,
        y: cursorY,
      });
      cursorY += card.height + cardGap;
    }
  }

  if (currentPage.blocks.length > 0 || pages.length === 0) {
    currentPage.endY = cursorY;
    pages.push(currentPage);
  }

  // Render each page to JPEG data URL
  const totalPages = pages.length;
  const pageDataUrls: string[] = [];
  const linkAreas: BrochureLinkArea[] = [];
  const qrPlacements: BrochureQrPlacement[] = [];
  const clickableQrUrl = getSafeClickableUrl(effectiveQrUrl);

  const registerQrAnnotations = (
    pageIndex: number,
    linkRectPx?: { x: number; y: number; w: number; h: number },
    qrCodeBoxPx?: { x: number; y: number; size: number }
  ) => {
    if (linkRectPx && clickableQrUrl) {
      linkAreas.push({
        pageIndex,
        xMm: (linkRectPx.x / widthPx) * widthMm,
        yMm: (linkRectPx.y / heightPx) * heightMm,
        wMm: (linkRectPx.w / widthPx) * widthMm,
        hMm: (linkRectPx.h / heightPx) * heightMm,
        url: clickableQrUrl,
      });
    }
    if (qrCodeBoxPx && effectiveQrUrl) {
      qrPlacements.push({
        pageIndex,
        xMm: (qrCodeBoxPx.x / widthPx) * widthMm,
        yMm: (qrCodeBoxPx.y / heightPx) * heightMm,
        sizeMm: (qrCodeBoxPx.size / widthPx) * widthMm,
        url: effectiveQrUrl,
      });
    }
  };

  for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
    const spec = pages[pageIdx];
    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = widthPx;
    pageCanvas.height = heightPx;
    const ctx = pageCanvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable');
    }

    // Page background
    ctx.fillStyle = palette.pageBg;
    ctx.fillRect(0, 0, widthPx, heightPx);

    if (spec.isFirst) {
      const mastheadResult = drawMasthead(
        ctx,
        widthPx,
        marginX,
        options,
        palette,
        logoImage,
        qrMatrix,
        dishes.length,
        photoCount,
        lang
      );
      registerQrAnnotations(pageIdx, mastheadResult.qrRectPx, mastheadResult.qrCodeBoxPx);
    } else {
      drawRunningHeader(
        ctx,
        widthPx,
        marginX,
        restaurantTitle,
        spec.sectionHint,
        palette
      );
    }

    for (const block of spec.blocks) {
      if (block.type === 'section') {
        drawSectionHeader(
          ctx,
          block.title,
          block.count,
          marginX,
          block.y,
          contentWidth,
          palette,
          lang
        );
      } else {
        drawDishCard(
          ctx,
          block.layout,
          marginX,
          block.y,
          contentWidth,
          palette,
          lang
        );
      }
    }

    // Add a closing QR callout card on the final page of multi-page brochures when space permits
    if (
      qrMatrix &&
      effectiveQrUrl &&
      totalPages > 1 &&
      pageIdx === totalPages - 1 &&
      spec.endY + 10 + CLOSING_QR_BANNER_HEIGHT <= maxContentBottom
    ) {
      const bannerResult = drawClosingQrBanner(
        ctx,
        marginX,
        spec.endY + 10,
        contentWidth,
        qrMatrix,
        effectiveQrUrl,
        palette,
        lang
      );
      registerQrAnnotations(pageIdx, bannerResult.linkRectPx, bannerResult.qrCodeBoxPx);
    }

    drawPageFooter(
      ctx,
      widthPx,
      heightPx,
      marginX,
      restaurantTitle,
      pageIdx + 1,
      totalPages,
      palette,
      lang
    );

    pageDataUrls.push(pageCanvas.toDataURL('image/jpeg', 0.92));
  }

  return {
    pageDataUrls,
    pageCount: totalPages,
    paperSize: options.paperSize,
    widthMm,
    heightMm,
    widthPx,
    heightPx,
    hasQrCode: Boolean(qrMatrix),
    qrCodeUrl: qrMatrix ? effectiveQrUrl : '',
    linkAreas,
    qrPlacements,
  };
}

export function downloadBrochurePdf(
  rendered: RenderedBrochure,
  restaurantName: string
): string {
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: rendered.paperSize === 'a4' ? 'a4' : 'letter',
    compress: true,
  });

  rendered.pageDataUrls.forEach((dataUrl, idx) => {
    if (idx > 0) {
      pdf.addPage();
    }
    pdf.addImage(
      dataUrl,
      'JPEG',
      0,
      0,
      rendered.widthMm,
      rendered.heightMm,
      undefined,
      'FAST'
    );

    // Overlay razor-sharp native vector QR codes on top of the page image so they scan cleanly at any print size
    const pageQrs = (rendered.qrPlacements || []).filter(
      (placement) => placement.pageIndex === idx
    );
    for (const placement of pageQrs) {
      const matrix = createBrochureQrMatrix(placement.url);
      if (!matrix) continue;
      const quiet = 2;
      const totalModules = matrix.size + quiet * 2;
      const cellMm = placement.sizeMm / totalModules;

      pdf.setFillColor(255, 255, 255);
      pdf.rect(placement.xMm, placement.yMm, placement.sizeMm, placement.sizeMm, 'F');

      pdf.setFillColor(17, 17, 17);
      for (let row = 0; row < matrix.size; row++) {
        for (let col = 0; col < matrix.size; col++) {
          if (matrix.get(row, col)) {
            pdf.rect(
              placement.xMm + (col + quiet) * cellMm,
              placement.yMm + (row + quiet) * cellMm,
              cellMm + 0.02,
              cellMm + 0.02,
              'F'
            );
          }
        }
      }
    }

    const pageLinks = (rendered.linkAreas || []).filter(
      (area) => area.pageIndex === idx
    );
    for (const area of pageLinks) {
      pdf.link(area.xMm, area.yMm, area.wMm, area.hMm, { url: area.url });
    }
  });

  const safeSlug =
    restaurantName
      .trim()
      .replace(/[/\\?%*:|"<>]/g, '-')
      .replace(/\s+/g, '-') || 'Menu';
  const fileName = `${safeSlug}-Brochure-${new Date().toISOString().slice(0, 10)}.pdf`;
  pdf.save(fileName);
  return fileName;
}

export async function printBrochurePages(
  rendered: RenderedBrochure,
  documentTitle: string
): Promise<void> {
  if (typeof document === 'undefined') return;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    throw new Error('Could not initialize print frame');
  }

  const cssSize = rendered.paperSize === 'a4' ? 'A4 portrait' : 'letter portrait';

  doc.title = documentTitle;
  const styleEl = doc.createElement('style');
  styleEl.textContent = [
    `@page { size: ${cssSize}; margin: 0; }`,
    '* { box-sizing: border-box; }',
    'html, body { margin: 0; padding: 0; background: #fff; }',
    '.page { width: 100%; height: 100vh; page-break-after: always; break-after: page; display: flex; align-items: center; justify-content: center; overflow: hidden; }',
    '.page.last { page-break-after: auto; break-after: auto; }',
    'img { width: 100%; height: 100%; object-fit: contain; display: block; }',
  ].join('\n');
  doc.head.replaceChildren(styleEl);

  const pageNodes: HTMLElement[] = [];
  rendered.pageDataUrls.forEach((url, i) => {
    if (!/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(url)) {
      return;
    }
    const pageDiv = doc.createElement('div');
    pageDiv.className =
      i === rendered.pageDataUrls.length - 1 ? 'page last' : 'page';
    const imgEl = doc.createElement('img');
    imgEl.src = url;
    imgEl.alt = `Page ${i + 1}`;
    pageDiv.appendChild(imgEl);
    pageNodes.push(pageDiv);
  });
  doc.body.replaceChildren(...pageNodes);

  // Wait for embedded images inside iframe to decode
  const imgs = Array.from(doc.querySelectorAll('img'));
  await Promise.all(
    imgs.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            img.onload = () => resolve();
            img.onerror = () => resolve();
          })
    )
  );

  await new Promise((r) => setTimeout(r, 80));

  try {
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
  } finally {
    setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 1500);
  }
}
