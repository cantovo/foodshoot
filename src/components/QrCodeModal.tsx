/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Check,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Loader2,
  Printer,
  QrCode,
  RefreshCw,
  Smartphone,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { PublicDish } from './MenuBadges';
import { Language, TEXT } from '../i18n/translations';

interface QrCodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  dishes: PublicDish[];
  selectedStyle: string;
  publishedMenuId: string | null;
  onPublishedMenuId: (id: string) => void;
  restaurantName: string;
  onRestaurantNameChange: (name: string) => void;
  subtitle: string;
  onSubtitleChange: (subtitle: string) => void;
  onSaveQrToDrive?: (blob: Blob, fileName: string) => Promise<string | null>;
}

function slugifyFileName(value: string): string {
  return (
    value
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-+|-+$/g, '') || 'restaurant-menu'
  );
}

function triggerDownload(url: string, fileName: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const trimmedText = text.trim();
  if (!trimmedText) return [];
  const hasSpaces = /\s/.test(trimmedText);
  const tokens = hasSpaces ? trimmedText.split(/\s+/) : Array.from(trimmedText);
  const joiner = hasSpaces ? ' ' : '';

  const lines: string[] = [];
  let current = tokens[0];

  for (let i = 1; i < tokens.length; i++) {
    const candidate = `${current}${joiner}${tokens[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = tokens[i];
      if (lines.length === maxLines - 1) {
        const rest = [current, ...tokens.slice(i + 1)].join(joiner);
        let trimmed = rest;
        while (trimmed.length > 2 && ctx.measureText(`${trimmed}...`).width > maxWidth) {
          trimmed = trimmed.slice(0, -1);
        }
        lines.push(trimmed === rest ? rest : `${trimmed}...`);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines;
}

async function renderTableCardBlob(opts: {
  qrDataUrl: string;
  restaurantName: string;
  subtitle: string;
  dishCount: number;
  photoCount: number;
  lang: Language;
}): Promise<Blob> {
  const q = TEXT[opts.lang].qrModal;
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1180;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error(q.cardExportError);
  }

  // Background
  ctx.fillStyle = '#fafafa';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Outer card frame
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#e4e4e7';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(48, 48, 804, 1084, 36);
  ctx.fill();
  ctx.stroke();

  // Top dark accent band
  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.roundRect(48, 48, 804, 18, [36, 36, 0, 0]);
  ctx.fill();

  // Kicker
  ctx.fillStyle = '#71717a';
  ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(q.cardKicker, canvas.width / 2, 132);

  // Restaurant Name
  ctx.fillStyle = '#18181b';
  ctx.font = 'bold 52px system-ui, -apple-system, sans-serif';
  const titleLines = wrapCanvasText(
    ctx,
    opts.restaurantName || q.defaultRestaurantName,
    700,
    2
  );
  let y = 202;
  for (const line of titleLines) {
    ctx.fillText(line, canvas.width / 2, y);
    y += 62;
  }

  // Subtitle
  if (opts.subtitle.trim()) {
    ctx.fillStyle = '#52525b';
    ctx.font = '500 24px system-ui, -apple-system, sans-serif';
    const subLines = wrapCanvasText(ctx, opts.subtitle.trim(), 680, 2);
    y += 4;
    for (const line of subLines) {
      ctx.fillText(line, canvas.width / 2, y);
      y += 34;
    }
  }

  // QR Container
  const qrBoxSize = 540;
  const qrBoxX = (canvas.width - qrBoxSize) / 2;
  const qrBoxY = Math.max(330, y + 24);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#d4d4d8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 28);
  ctx.fill();
  ctx.stroke();

  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error(q.renderError));
    img.src = opts.qrDataUrl;
  });

  const qrPadding = 32;
  ctx.drawImage(
    img,
    qrBoxX + qrPadding,
    qrBoxY + qrPadding,
    qrBoxSize - qrPadding * 2,
    qrBoxSize - qrPadding * 2
  );

  // Callout below QR
  const footerY = qrBoxY + qrBoxSize + 68;
  ctx.fillStyle = '#18181b';
  ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(q.cardCta, canvas.width / 2, footerY);

  ctx.fillStyle = '#71717a';
  ctx.font = '500 22px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    q.cardStats(opts.dishCount, opts.photoCount),
    canvas.width / 2,
    footerY + 42
  );

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error(q.cardExportError));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
}

export const QrCodeModal: React.FC<QrCodeModalProps> = ({
  isOpen,
  onClose,
  lang,
  dishes,
  selectedStyle,
  publishedMenuId,
  onPublishedMenuId,
  restaurantName,
  onRestaurantNameChange,
  subtitle,
  onSubtitleChange,
  onSaveQrToDrive,
}) => {
  const q = TEXT[lang].qrModal;
  const [isPublishing, setIsPublishing] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrSvg, setQrSvg] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isSavingDrive, setIsSavingDrive] = useState(false);
  const [savedDriveUrl, setSavedDriveUrl] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const menuUrl = publishedMenuId
    ? `${window.location.origin}${window.location.pathname}?menu=${encodeURIComponent(publishedMenuId)}&lang=${lang}`
    : '';

  const photoCount = dishes.filter((d) => Boolean(d.imageUrl)).length;

  const publishOrUpdateMenu = useCallback(async () => {
    if (dishes.length === 0) return;
    setIsPublishing(true);
    setLocalError(null);
    setSavedDriveUrl(null);
    try {
      const payload = {
        restaurantName: restaurantName.trim() || q.defaultRestaurantName,
        subtitle: subtitle.trim(),
        style: selectedStyle,
        dishes: dishes.map((d) => ({
          id: d.id,
          name: d.name,
          description: d.description,
          price: d.price,
          category: d.category || 'Entrees',
          dietaryTags: d.dietaryTags || [],
          allergens: d.allergens || [],
          spiceLevel: d.spiceLevel,
          pairing: d.pairing,
          ingredients: d.ingredients || [],
          nutrition: d.nutrition,
          imageUrl: d.imageUrl,
        })),
      };

      const endpoint = publishedMenuId
        ? `/api/menus/${encodeURIComponent(publishedMenuId)}`
        : '/api/menus';
      const method = publishedMenuId ? 'PUT' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || q.publishError);
      }

      onPublishedMenuId(data.id);
      setLastSyncedAt(data.updatedAt || new Date().toISOString());
    } catch (err: any) {
      setLocalError(err?.message || q.publishError);
    } finally {
      setIsPublishing(false);
    }
  }, [
    dishes,
    onPublishedMenuId,
    publishedMenuId,
    q.defaultRestaurantName,
    q.publishError,
    restaurantName,
    selectedStyle,
    subtitle,
  ]);

  useEffect(() => {
    if (isOpen && dishes.length > 0 && !publishedMenuId && !isPublishing) {
      void publishOrUpdateMenu();
    }
  }, [dishes.length, isOpen, isPublishing, publishOrUpdateMenu, publishedMenuId]);

  useEffect(() => {
    if (!menuUrl) {
      setQrDataUrl(null);
      setQrSvg(null);
      return;
    }

    let cancelled = false;
    const buildQr = async () => {
      try {
        const [dataUrl, svgString] = await Promise.all([
          QRCode.toDataURL(menuUrl, {
            width: 720,
            margin: 2,
            errorCorrectionLevel: 'M',
            color: {
              dark: '#18181b',
              light: '#ffffff',
            },
          }),
          QRCode.toString(menuUrl, {
            type: 'svg',
            margin: 2,
            errorCorrectionLevel: 'M',
            color: {
              dark: '#18181b',
              light: '#ffffff',
            },
          }),
        ]);
        if (!cancelled) {
          setQrDataUrl(dataUrl);
          setQrSvg(svgString);
        }
      } catch (err: any) {
        if (!cancelled) {
          setLocalError(err?.message || q.renderError);
        }
      }
    };
    void buildQr();
    return () => {
      cancelled = true;
    };
  }, [menuUrl, q.renderError]);

  const handleCopyLink = async () => {
    if (!menuUrl) return;
    try {
      await navigator.clipboard.writeText(menuUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setLocalError(q.copyError);
    }
  };

  const handleDownloadQrPng = () => {
    if (!qrDataUrl) return;
    const base = slugifyFileName(restaurantName);
    triggerDownload(qrDataUrl, `${base}-menu-qr.png`);
  };

  const handleDownloadQrSvg = () => {
    if (!qrSvg) return;
    const blob = new Blob([qrSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const base = slugifyFileName(restaurantName);
    triggerDownload(url, `${base}-menu-qr.svg`);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadTableCard = async () => {
    if (!qrDataUrl) return;
    try {
      const blob = await renderTableCardBlob({
        qrDataUrl,
        restaurantName,
        subtitle,
        dishCount: dishes.length,
        photoCount,
        lang,
      });
      const url = URL.createObjectURL(blob);
      const base = slugifyFileName(restaurantName);
      triggerDownload(url, `${base}-table-qr-card.png`);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err: any) {
      setLocalError(err?.message || q.cardExportError);
    }
  };

  const handleSaveToDrive = async () => {
    if (!qrDataUrl || !onSaveQrToDrive) return;
    setIsSavingDrive(true);
    setLocalError(null);
    try {
      const blob = await renderTableCardBlob({
        qrDataUrl,
        restaurantName,
        subtitle,
        dishCount: dishes.length,
        photoCount,
        lang,
      });
      const base = slugifyFileName(restaurantName);
      const link = await onSaveQrToDrive(blob, `${base}-table-qr-card.png`);
      if (link) {
        setSavedDriveUrl(link);
      }
    } catch (err: any) {
      setLocalError(err?.message || q.saveDriveError);
    } finally {
      setIsSavingDrive(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            className="bg-white rounded-3xl border border-zinc-200 shadow-2xl w-full max-w-3xl overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between gap-4 bg-zinc-50/70">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-zinc-900 text-white flex items-center justify-center shrink-0">
                  <QrCode size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-zinc-900">{q.title}</h3>
                  <p className="text-xs text-zinc-500">{q.subtitle}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={q.closeAria}
                className="p-2 text-zinc-400 hover:text-zinc-800 hover:bg-zinc-200/60 rounded-full transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 grid grid-cols-1 md:grid-cols-12 gap-6">
              {/* Left Column: QR Preview */}
              <div className="md:col-span-5 flex flex-col items-center justify-center bg-zinc-50 border border-zinc-200 rounded-2xl p-6 text-center">
                {isPublishing && !qrDataUrl ? (
                  <div className="py-16 flex flex-col items-center gap-3">
                    <Loader2 size={28} className="animate-spin text-zinc-900" />
                    <p className="text-xs font-semibold text-zinc-500">{q.publishing}</p>
                  </div>
                ) : qrDataUrl ? (
                  <>
                    <div className="bg-white p-4 rounded-2xl border border-zinc-200 shadow-sm mb-4">
                      <img
                        src={qrDataUrl}
                        alt={`QR Code for ${restaurantName}`}
                        className="w-48 h-48 object-contain"
                      />
                    </div>
                    <p className="text-sm font-bold text-zinc-900 line-clamp-1">
                      {restaurantName || q.defaultRestaurantName}
                    </p>
                    <p className="text-[11px] text-zinc-500 mt-0.5">
                      {q.statsSummary(dishes.length, photoCount)}
                    </p>
                    {lastSyncedAt && (
                      <p className="text-[10px] text-emerald-700 font-medium mt-2">
                        {q.syncedAt(new Date(lastSyncedAt).toLocaleTimeString())}
                      </p>
                    )}
                  </>
                ) : (
                  <div className="py-12 text-xs text-zinc-500">{q.promptClickGenerate}</div>
                )}
              </div>

              {/* Right Column: Settings & Downloads */}
              <div className="md:col-span-7 flex flex-col justify-between space-y-5">
                {localError && (
                  <div className="bg-red-50 border border-red-200 text-red-800 px-3.5 py-2.5 rounded-xl text-xs flex items-center gap-2">
                    <AlertCircle size={15} className="shrink-0" />
                    <span>{localError}</span>
                  </div>
                )}

                <div className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="qr-restaurant-name"
                      className="block text-[11px] font-bold uppercase tracking-wider text-zinc-500 mb-1.5"
                    >
                      {q.restaurantLabel}
                    </label>
                    <input
                      id="qr-restaurant-name"
                      type="text"
                      value={restaurantName}
                      onChange={(e) => onRestaurantNameChange(e.target.value)}
                      placeholder={q.restaurantPlaceholder}
                      className="w-full px-3.5 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="qr-menu-subtitle"
                      className="block text-[11px] font-bold uppercase tracking-wider text-zinc-500 mb-1.5"
                    >
                      {q.taglineLabel}
                    </label>
                    <input
                      id="qr-menu-subtitle"
                      type="text"
                      value={subtitle}
                      onChange={(e) => onSubtitleChange(e.target.value)}
                      placeholder={q.taglinePlaceholder}
                      className="w-full px-3.5 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => void publishOrUpdateMenu()}
                    disabled={isPublishing || dishes.length === 0}
                    className="w-full py-2.5 px-4 rounded-xl bg-zinc-900 text-white text-xs font-bold hover:bg-zinc-800 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {isPublishing ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <RefreshCw size={14} />
                    )}
                    {publishedMenuId ? q.syncUpdatesBtn : q.generateBtn}
                  </button>
                </div>

                {menuUrl && (
                  <div className="space-y-3 pt-2 border-t border-zinc-100">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={menuUrl}
                        aria-label={q.urlAria}
                        className="flex-1 px-3 py-2 text-xs text-zinc-600 bg-zinc-50 border border-zinc-200 rounded-xl font-mono truncate"
                      />
                      <button
                        type="button"
                        onClick={handleCopyLink}
                        className="px-3 py-2 rounded-xl border border-zinc-200 hover:bg-zinc-50 text-xs font-semibold text-zinc-700 inline-flex items-center gap-1.5 shrink-0"
                      >
                        {copiedLink ? (
                          <>
                            <Check size={14} className="text-emerald-600" />
                            {q.copiedBtn}
                          </>
                        ) : (
                          <>
                            <Copy size={14} />
                            {q.copyBtn}
                          </>
                        )}
                      </button>
                      <a
                        href={menuUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-2 rounded-xl border border-zinc-200 hover:bg-zinc-50 text-xs font-semibold text-zinc-700 inline-flex items-center gap-1.5 shrink-0"
                        title={q.previewTitle}
                      >
                        <Smartphone size={14} />
                        {q.previewBtn}
                        <ExternalLink size={12} />
                      </a>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={handleDownloadQrPng}
                        disabled={!qrDataUrl}
                        className="py-2.5 px-3.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        <Download size={14} />
                        {q.downloadPngBtn}
                      </button>

                      <button
                        type="button"
                        onClick={handleDownloadQrSvg}
                        disabled={!qrSvg}
                        className="py-2.5 px-3.5 rounded-xl border border-zinc-200 hover:bg-zinc-50 text-zinc-800 text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        <FileCode2 size={14} />
                        {q.downloadSvgBtn}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDownloadTableCard()}
                        disabled={!qrDataUrl}
                        className="py-2.5 px-3.5 rounded-xl border border-zinc-200 hover:bg-zinc-50 text-zinc-800 text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        <Printer size={14} />
                        {q.downloadCardBtn}
                      </button>

                      {onSaveQrToDrive && (
                        <button
                          type="button"
                          onClick={() => void handleSaveToDrive()}
                          disabled={!qrDataUrl || isSavingDrive}
                          className="py-2.5 px-3.5 rounded-xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-900 text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          {isSavingDrive ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <CloudUpload size={14} />
                          )}
                          {isSavingDrive ? q.savingDriveBtn : q.saveDriveBtn}
                        </button>
                      )}
                    </div>

                    {savedDriveUrl && (
                      <div className="text-xs text-emerald-700 font-semibold flex items-center gap-1.5">
                        <Check size={14} />
                        <span>{q.savedToDriveMsg}</span>
                        <a
                          href={savedDriveUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline inline-flex items-center gap-1"
                        >
                          {q.openLink} <ExternalLink size={11} />
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
