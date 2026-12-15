/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type WatermarkMode = 'text' | 'logo' | 'both';

export type WatermarkPosition =
  | 'bottom-right'
  | 'bottom-left'
  | 'top-right'
  | 'top-left'
  | 'center';

export type WatermarkSize = 'sm' | 'md' | 'lg';

export interface WatermarkSettings {
  enabled: boolean;
  mode: WatermarkMode;
  restaurantName: string;
  logoDataUrl: string | null;
  position: WatermarkPosition;
  size: WatermarkSize;
  opacity: number;
}

export const WATERMARK_STORAGE_KEY = 'vfp_watermark_settings_v1';

export const DEFAULT_WATERMARK_SETTINGS: WatermarkSettings = {
  enabled: false,
  mode: 'both',
  restaurantName: '',
  logoDataUrl: null,
  position: 'bottom-right',
  size: 'md',
  opacity: 0.85,
};

export function loadWatermarkSettings(): WatermarkSettings {
  if (typeof window === 'undefined') return DEFAULT_WATERMARK_SETTINGS;
  try {
    const raw = localStorage.getItem(WATERMARK_STORAGE_KEY);
    if (!raw) return DEFAULT_WATERMARK_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<WatermarkSettings>;
    const mode: WatermarkMode =
      parsed.mode === 'text' || parsed.mode === 'logo' || parsed.mode === 'both'
        ? parsed.mode
        : DEFAULT_WATERMARK_SETTINGS.mode;
    const position: WatermarkPosition =
      parsed.position === 'bottom-right' ||
      parsed.position === 'bottom-left' ||
      parsed.position === 'top-right' ||
      parsed.position === 'top-left' ||
      parsed.position === 'center'
        ? parsed.position
        : DEFAULT_WATERMARK_SETTINGS.position;
    const size: WatermarkSize =
      parsed.size === 'sm' || parsed.size === 'md' || parsed.size === 'lg'
        ? parsed.size
        : DEFAULT_WATERMARK_SETTINGS.size;
    const opacity =
      typeof parsed.opacity === 'number' && Number.isFinite(parsed.opacity)
        ? Math.min(1, Math.max(0.25, parsed.opacity))
        : DEFAULT_WATERMARK_SETTINGS.opacity;

    return {
      enabled: Boolean(parsed.enabled),
      mode,
      restaurantName: typeof parsed.restaurantName === 'string' ? parsed.restaurantName : '',
      logoDataUrl: typeof parsed.logoDataUrl === 'string' ? parsed.logoDataUrl : null,
      position,
      size,
      opacity,
    };
  } catch {
    return DEFAULT_WATERMARK_SETTINGS;
  }
}

export function persistWatermarkSettings(settings: WatermarkSettings): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(WATERMARK_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors (for instance with large embedded logos)
  }
}

export function hasWatermarkText(settings: WatermarkSettings): boolean {
  return (
    (settings.mode === 'text' || settings.mode === 'both') &&
    settings.restaurantName.trim().length > 0
  );
}

export function hasWatermarkLogo(settings: WatermarkSettings): boolean {
  return (settings.mode === 'logo' || settings.mode === 'both') && Boolean(settings.logoDataUrl);
}

export function isWatermarkActive(settings: WatermarkSettings): boolean {
  if (!settings.enabled) return false;
  return hasWatermarkText(settings) || hasWatermarkLogo(settings);
}

export function getWatermarkSignature(settings: WatermarkSettings): string {
  if (!isWatermarkActive(settings)) return 'none';
  const textPart = hasWatermarkText(settings) ? settings.restaurantName.trim() : '';
  const logoPart = hasWatermarkLogo(settings) && settings.logoDataUrl
    ? `${settings.logoDataUrl.length}:${settings.logoDataUrl.slice(-24)}`
    : '';
  return `${settings.mode}|${settings.position}|${settings.size}|${settings.opacity.toFixed(2)}|${textPart}|${logoPart}`;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image for watermarking.'));
    img.src = src;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read uploaded logo file.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read uploaded logo file.'));
    reader.readAsDataURL(file);
  });
}

export async function readAndOptimizeLogoFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('INVALID_LOGO_TYPE');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(rawDataUrl);

  const naturalWidth = img.naturalWidth || 512;
  const naturalHeight = img.naturalHeight || 512;
  const maxDimension = 512;
  const scale = Math.min(1, maxDimension / Math.max(naturalWidth, naturalHeight));
  const targetWidth = Math.max(1, Math.round(naturalWidth * scale));
  const targetHeight = Math.max(1, Math.round(naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return rawDataUrl;
  }

  ctx.clearRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
  return canvas.toDataURL('image/png');
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

export async function applyWatermarkToDataUrl(
  imageDataUrl: string,
  settings: WatermarkSettings
): Promise<string> {
  if (!isWatermarkActive(settings)) {
    return imageDataUrl;
  }

  const baseImage = await loadImageElement(imageDataUrl);
  const width = baseImage.naturalWidth || baseImage.width;
  const height = baseImage.naturalHeight || baseImage.height;

  if (!width || !height) {
    return imageDataUrl;
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return imageDataUrl;
  }

  // Draw clean original dish photography first
  ctx.drawImage(baseImage, 0, 0, width, height);

  const showText = hasWatermarkText(settings);
  const showLogo = hasWatermarkLogo(settings);
  const textValue = settings.restaurantName.trim();

  let logoImage: HTMLImageElement | null = null;
  if (showLogo && settings.logoDataUrl) {
    try {
      logoImage = await loadImageElement(settings.logoDataUrl);
    } catch {
      logoImage = null;
    }
  }

  if (!showText && !logoImage) {
    return imageDataUrl;
  }

  const minDim = Math.min(width, height);
  const sizeFactor = settings.size === 'sm' ? 0.78 : settings.size === 'lg' ? 1.3 : 1.0;
  const edgeMargin = Math.max(18, Math.round(minDim * 0.042));
  const opacity = Math.min(1, Math.max(0.25, settings.opacity));

  const fontSize = Math.max(15, Math.round(minDim * 0.032 * sizeFactor));
  const fontSpec = `600 ${fontSize}px "Inter", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif`;

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.font = fontSpec;
  ctx.textBaseline = 'middle';

  // Logo-only watermark: clean floating mark with subtle drop shadow (no opaque box)
  if (!showText && logoImage) {
    const maxLogoBox = Math.max(44, Math.round(minDim * 0.16 * sizeFactor));
    const logoAspect = (logoImage.naturalWidth || 1) / Math.max(1, logoImage.naturalHeight || 1);
    let drawW = maxLogoBox;
    let drawH = maxLogoBox;
    if (logoAspect >= 1) {
      drawH = Math.round(maxLogoBox / logoAspect);
    } else {
      drawW = Math.round(maxLogoBox * logoAspect);
    }

    let x = edgeMargin;
    let y = edgeMargin;
    if (settings.position === 'bottom-right') {
      x = width - edgeMargin - drawW;
      y = height - edgeMargin - drawH;
    } else if (settings.position === 'bottom-left') {
      x = edgeMargin;
      y = height - edgeMargin - drawH;
    } else if (settings.position === 'top-right') {
      x = width - edgeMargin - drawW;
      y = edgeMargin;
    } else if (settings.position === 'top-left') {
      x = edgeMargin;
      y = edgeMargin;
    } else {
      x = Math.round((width - drawW) / 2);
      y = Math.round((height - drawH) / 2);
    }

    ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
    ctx.shadowBlur = Math.max(6, Math.round(minDim * 0.015));
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.max(2, Math.round(minDim * 0.004));
    ctx.drawImage(logoImage, x, y, drawW, drawH);
    ctx.restore();
    return canvas.toDataURL('image/png');
  }

  // Text or Logo + Text badge: frosted dark editorial pill so it reads cleanly on any dish background
  const padX = Math.max(14, Math.round(fontSize * 0.85));
  const padY = Math.max(9, Math.round(fontSize * 0.52));
  const gap = Math.max(8, Math.round(fontSize * 0.5));

  let logoDrawW = 0;
  let logoDrawH = 0;
  if (logoImage) {
    const targetLogoH = Math.max(20, Math.round(fontSize * 1.45));
    const logoAspect = (logoImage.naturalWidth || 1) / Math.max(1, logoImage.naturalHeight || 1);
    logoDrawH = targetLogoH;
    logoDrawW = Math.min(Math.round(targetLogoH * 2.4), Math.round(targetLogoH * logoAspect));
    if (logoDrawW > targetLogoH * 1.8) {
      logoDrawW = Math.round(targetLogoH * 1.8);
      logoDrawH = Math.max(14, Math.round(logoDrawW / logoAspect));
    }
  }

  const maxBadgeWidth = Math.max(180, width - edgeMargin * 2);
  let displayText = textValue;
  let measuredTextWidth = ctx.measureText(displayText).width;
  const logoReservedWidth = logoImage ? logoDrawW + gap : 0;
  const maxTextWidth = Math.max(60, maxBadgeWidth - padX * 2 - logoReservedWidth);

  if (measuredTextWidth > maxTextWidth) {
    while (displayText.length > 1 && ctx.measureText(`${displayText}…`).width > maxTextWidth) {
      displayText = displayText.slice(0, -1);
    }
    displayText = `${displayText}…`;
    measuredTextWidth = ctx.measureText(displayText).width;
  }

  const contentHeight = Math.max(fontSize * 1.25, logoDrawH);
  const badgeWidth = Math.round(padX * 2 + logoReservedWidth + measuredTextWidth);
  const badgeHeight = Math.round(padY * 2 + contentHeight);
  const radius = Math.round(badgeHeight / 2);

  let badgeX = edgeMargin;
  let badgeY = edgeMargin;
  if (settings.position === 'bottom-right') {
    badgeX = width - edgeMargin - badgeWidth;
    badgeY = height - edgeMargin - badgeHeight;
  } else if (settings.position === 'bottom-left') {
    badgeX = edgeMargin;
    badgeY = height - edgeMargin - badgeHeight;
  } else if (settings.position === 'top-right') {
    badgeX = width - edgeMargin - badgeWidth;
    badgeY = edgeMargin;
  } else if (settings.position === 'top-left') {
    badgeX = edgeMargin;
    badgeY = edgeMargin;
  } else {
    badgeX = Math.round((width - badgeWidth) / 2);
    badgeY = Math.round((height - badgeHeight) / 2);
  }

  // Soft shadow behind frosted pill
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.32)';
  ctx.shadowBlur = Math.max(8, Math.round(minDim * 0.018));
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = Math.max(2, Math.round(minDim * 0.005));
  drawRoundedRect(ctx, badgeX, badgeY, badgeWidth, badgeHeight, radius);
  ctx.fillStyle = 'rgba(18, 18, 22, 0.62)';
  ctx.fill();
  ctx.restore();

  // Crisp subtle border
  drawRoundedRect(ctx, badgeX, badgeY, badgeWidth, badgeHeight, radius);
  ctx.lineWidth = Math.max(1, Math.round(minDim * 0.0018));
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.stroke();

  let cursorX = badgeX + padX;
  const centerY = badgeY + badgeHeight / 2;

  if (logoImage) {
    const logoY = Math.round(centerY - logoDrawH / 2);
    ctx.drawImage(logoImage, cursorX, logoY, logoDrawW, logoDrawH);
    cursorX += logoDrawW + gap;
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1;
  ctx.fillText(displayText, cursorX, centerY + fontSize * 0.03);

  ctx.restore();
  return canvas.toDataURL('image/png');
}
