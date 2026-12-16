/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileDown,
  Loader2,
  Printer,
  QrCode,
  RefreshCw,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Language, TEXT } from '../i18n/translations';
import { isWatermarkActive, WatermarkSettings } from '../utils/watermark';
import {
  BrochureDish,
  BrochurePaperSize,
  BrochureTheme,
  downloadBrochurePdf,
  printBrochurePages,
  RenderedBrochure,
  renderBrochurePages,
} from '../utils/pdfBrochure';

interface PdfBrochureModalProps {
  isOpen: boolean;
  onClose: () => void;
  dishes: BrochureDish[];
  lang: Language;
  selectedStyle: string;
  publishedMenuId: string | null;
  onPublishedMenuId: (id: string) => void;
  defaultRestaurantName: string;
  defaultSubtitle: string;
  watermarkSettings: WatermarkSettings;
  onExported?: (fileName: string) => void;
}

export const PdfBrochureModal: React.FC<PdfBrochureModalProps> = ({
  isOpen,
  onClose,
  dishes,
  lang,
  selectedStyle,
  publishedMenuId,
  onPublishedMenuId,
  defaultRestaurantName,
  defaultSubtitle,
  watermarkSettings,
  onExported,
}) => {
  const t = TEXT[lang];
  const pb = t.pdfBrochure;

  const [restaurantName, setRestaurantName] = useState(defaultRestaurantName);
  const [subtitle, setSubtitle] = useState(defaultSubtitle);
  const [paperSize, setPaperSize] = useState<BrochurePaperSize>('a4');
  const [theme, setTheme] = useState<BrochureTheme>('classic');
  const [includeIngredients, setIncludeIngredients] = useState(true);
  const [includeBadges, setIncludeBadges] = useState(true);
  const [includeNutrition, setIncludeNutrition] = useState(true);
  const [includePairings, setIncludePairings] = useState(true);
  const [applyWatermark, setApplyWatermark] = useState(() =>
    isWatermarkActive(watermarkSettings)
  );
  const [includeQrCode, setIncludeQrCode] = useState(true);
  const [customQrUrl, setCustomQrUrl] = useState('');
  const [isPublishingQr, setIsPublishingQr] = useState(false);
  const [qrPublishError, setQrPublishError] = useState<string | null>(null);

  const [localPublishedMenuId, setLocalPublishedMenuId] = useState<string | null>(
    publishedMenuId
  );
  const [rendered, setRendered] = useState<RenderedBrochure | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [isRendering, setIsRendering] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const renderSeqRef = useRef(0);
  const autoPublishAttemptedRef = useRef(false);
  const publishPromiseRef = useRef<Promise<string | null> | null>(null);
  const watermarkAvailable = isWatermarkActive(watermarkSettings);

  useEffect(() => {
    setLocalPublishedMenuId(publishedMenuId);
  }, [publishedMenuId]);

  const activeMenuId = publishedMenuId || localPublishedMenuId;
  const activeMenuIdRef = useRef<string | null>(activeMenuId);
  activeMenuIdRef.current = activeMenuId;

  const buildDigitalMenuUrl = useCallback(
    (menuId: string) =>
      `${window.location.origin}${window.location.pathname}?menu=${encodeURIComponent(menuId)}&lang=${lang}`,
    [lang]
  );

  const trimmedCustomQrUrl = customQrUrl.trim();
  const effectiveQrUrl = includeQrCode
    ? trimmedCustomQrUrl || (activeMenuId ? buildDigitalMenuUrl(activeMenuId) : '')
    : '';

  const publishDigitalMenuForQr = useCallback(
    async (options?: { forceSync?: boolean }): Promise<string | null> => {
      if (dishes.length === 0) return null;

      if (publishPromiseRef.current) {
        if (!options?.forceSync) {
          return publishPromiseRef.current;
        }
        await publishPromiseRef.current.catch(() => null);
      }

      const run = (async (): Promise<string | null> => {
        setIsPublishingQr(true);
        setQrPublishError(null);
        try {
          const payload = {
            restaurantName: restaurantName.trim() || t.qrModal.defaultRestaurantName,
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

          const currentId = activeMenuIdRef.current;
          const endpoint = currentId
            ? `/api/menus/${encodeURIComponent(currentId)}`
            : '/api/menus';
          const method = currentId ? 'PUT' : 'POST';

          let res = await fetch(endpoint, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          let data = await res.json().catch(() => ({}));

          if ((!res.ok || !data.id) && currentId && res.status === 404) {
            res = await fetch('/api/menus', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            });
            data = await res.json().catch(() => ({}));
          }

          if (!res.ok || !data.id) {
            throw new Error(data.error || pb.qrPublishError);
          }

          activeMenuIdRef.current = data.id;
          setLocalPublishedMenuId(data.id);
          onPublishedMenuId(data.id);
          return buildDigitalMenuUrl(data.id);
        } catch (err: any) {
          setQrPublishError(err?.message || pb.qrPublishError);
          return null;
        } finally {
          setIsPublishingQr(false);
        }
      })();

      publishPromiseRef.current = run;
      try {
        return await run;
      } finally {
        if (publishPromiseRef.current === run) {
          publishPromiseRef.current = null;
        }
      }
    },
    [
      buildDigitalMenuUrl,
      dishes,
      onPublishedMenuId,
      pb.qrPublishError,
      restaurantName,
      selectedStyle,
      subtitle,
      t.qrModal.defaultRestaurantName,
    ]
  );

  useEffect(() => {
    if (!isOpen) {
      autoPublishAttemptedRef.current = false;
      return;
    }
    setRestaurantName((prev) => (prev.trim() ? prev : defaultRestaurantName));
    setSubtitle((prev) => (prev.trim() ? prev : defaultSubtitle));
    setApplyWatermark(isWatermarkActive(watermarkSettings));
    setError(null);
    setQrPublishError(null);
  }, [isOpen, defaultRestaurantName, defaultSubtitle, watermarkSettings]);

  useEffect(() => {
    if (
      isOpen &&
      includeQrCode &&
      dishes.length > 0 &&
      !activeMenuId &&
      !trimmedCustomQrUrl &&
      !isPublishingQr &&
      !autoPublishAttemptedRef.current
    ) {
      autoPublishAttemptedRef.current = true;
      void publishDigitalMenuForQr();
    }
  }, [
    activeMenuId,
    dishes.length,
    includeQrCode,
    isOpen,
    isPublishingQr,
    publishDigitalMenuForQr,
    trimmedCustomQrUrl,
  ]);

  useEffect(() => {
    if (!isOpen || dishes.length === 0) return;

    // Wait for initial auto-publish to finish before rendering preview so we don't flash a QR-less preview
    if (includeQrCode && !effectiveQrUrl && isPublishingQr) {
      setIsRendering(true);
      return;
    }

    const seq = ++renderSeqRef.current;
    setIsRendering(true);
    setError(null);

    const timer = setTimeout(async () => {
      try {
        const result = await renderBrochurePages(
          dishes,
          {
            restaurantName,
            subtitle,
            paperSize,
            theme,
            includeIngredients,
            includeBadges,
            includeNutrition,
            includePairings,
            applyWatermark: applyWatermark && watermarkAvailable,
            watermarkSettings,
            includeQrCode,
            qrCodeUrl: effectiveQrUrl,
          },
          lang
        );
        if (renderSeqRef.current !== seq) return;
        setRendered(result);
        setCurrentPage((prev) => Math.min(Math.max(1, prev), result.pageCount));
      } catch (err: any) {
        if (renderSeqRef.current !== seq) return;
        console.error('Brochure render error:', err);
        setError(err?.message || pb.exportError);
      } finally {
        if (renderSeqRef.current === seq) {
          setIsRendering(false);
        }
      }
    }, 180);

    return () => clearTimeout(timer);
  }, [
    isOpen,
    dishes,
    restaurantName,
    subtitle,
    paperSize,
    theme,
    includeIngredients,
    includeBadges,
    includeNutrition,
    includePairings,
    applyWatermark,
    watermarkAvailable,
    watermarkSettings,
    includeQrCode,
    effectiveQrUrl,
    isPublishingQr,
    lang,
    pb.exportError,
  ]);

  const ensureLatestRendered = async (): Promise<RenderedBrochure> => {
    let resolvedQrUrl = '';
    if (includeQrCode) {
      if (trimmedCustomQrUrl) {
        resolvedQrUrl = trimmedCustomQrUrl;
      } else {
        const syncedUrl = await publishDigitalMenuForQr({ forceSync: true });
        resolvedQrUrl =
          syncedUrl ||
          (activeMenuIdRef.current ? buildDigitalMenuUrl(activeMenuIdRef.current) : '');
        if (!resolvedQrUrl) {
          throw new Error(pb.qrPublishError);
        }
      }
    }

    const expectedHasQr = includeQrCode && Boolean(resolvedQrUrl);
    if (
      rendered &&
      !isRendering &&
      rendered.hasQrCode === expectedHasQr &&
      (!expectedHasQr || rendered.qrCodeUrl === resolvedQrUrl)
    ) {
      return rendered;
    }

    const fresh = await renderBrochurePages(
      dishes,
      {
        restaurantName,
        subtitle,
        paperSize,
        theme,
        includeIngredients,
        includeBadges,
        includeNutrition,
        includePairings,
        applyWatermark: applyWatermark && watermarkAvailable,
        watermarkSettings,
        includeQrCode,
        qrCodeUrl: resolvedQrUrl,
      },
      lang
    );
    if (expectedHasQr && !fresh.hasQrCode) {
      throw new Error(pb.qrPublishError);
    }
    setRendered(fresh);
    setCurrentPage((prev) => Math.min(Math.max(1, prev), fresh.pageCount));
    return fresh;
  };

  const handleDownloadPdf = async () => {
    if (dishes.length === 0) return;
    setIsDownloading(true);
    setError(null);
    try {
      const latest = await ensureLatestRendered();
      const fileName = downloadBrochurePdf(
        latest,
        restaurantName.trim() || t.qrModal.defaultRestaurantName
      );
      onExported?.(fileName);
    } catch (err: any) {
      setError(err?.message || pb.exportError);
    } finally {
      setIsDownloading(false);
    }
  };

  const handlePrint = async () => {
    if (dishes.length === 0) return;
    setIsPrinting(true);
    setError(null);
    try {
      const latest = await ensureLatestRendered();
      await printBrochurePages(
        latest,
        restaurantName.trim() || t.qrModal.defaultRestaurantName
      );
    } catch (err: any) {
      setError(err?.message || pb.printError);
    } finally {
      setIsPrinting(false);
    }
  };

  const photoCount = dishes.filter((d) => Boolean(d.imageUrl)).length;
  const activePageUrl = rendered?.pageDataUrls[currentPage - 1];

  const themeChoices: Array<{
    id: BrochureTheme;
    label: string;
    swatchBg: string;
    swatchAccent: string;
  }> = [
    {
      id: 'classic',
      label: pb.themeClassic,
      swatchBg: 'bg-[#FAF7F0]',
      swatchAccent: 'bg-[#1F1B17] border-[#C9A462]',
    },
    {
      id: 'modern',
      label: pb.themeModern,
      swatchBg: 'bg-white',
      swatchAccent: 'bg-zinc-900 border-zinc-300',
    },
    {
      id: 'noir',
      label: pb.themeNoir,
      swatchBg: 'bg-[#121110]',
      swatchAccent: 'bg-[#D4AF6A] border-[#121110]',
    },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            className="bg-white rounded-3xl border border-zinc-200 shadow-2xl w-full max-w-5xl max-h-[92vh] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-zinc-900 text-white flex items-center justify-center shrink-0">
                  <BookOpen size={18} />
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold text-zinc-900 truncate">{pb.title}</h3>
                  <p className="text-xs text-zinc-500 truncate">{pb.subtitle}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={pb.closeAria}
                className="p-1.5 text-zinc-400 hover:text-zinc-700 rounded-lg"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
              {/* Left Settings Panel */}
              <div className="lg:col-span-4 p-6 border-b lg:border-b-0 lg:border-r border-zinc-200 space-y-5 bg-white">
                {error && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2 text-xs text-red-700">
                    <AlertCircle size={15} className="shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="space-y-3">
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 block mb-1.5">
                      {pb.restaurantLabel}
                    </label>
                    <input
                      type="text"
                      value={restaurantName}
                      onChange={(e) => setRestaurantName(e.target.value)}
                      placeholder={pb.restaurantPlaceholder}
                      className="w-full px-3.5 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 block mb-1.5">
                      {pb.subtitleLabel}
                    </label>
                    <input
                      type="text"
                      value={subtitle}
                      onChange={(e) => setSubtitle(e.target.value)}
                      placeholder={pb.subtitlePlaceholder}
                      className="w-full px-3.5 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900"
                    />
                  </div>
                </div>

                {/* Paper Size */}
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 block mb-2">
                    {pb.paperSizeLabel}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'a4', label: pb.paperA4 },
                        { id: 'letter', label: pb.paperLetter },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setPaperSize(item.id)}
                        className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all text-center ${
                          paperSize === item.id
                            ? 'bg-zinc-900 text-white border-zinc-900 shadow-xs'
                            : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:border-zinc-400'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Theme */}
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 block mb-2">
                    {pb.themeLabel}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {themeChoices.map((choice) => (
                      <button
                        key={choice.id}
                        type="button"
                        onClick={() => setTheme(choice.id)}
                        className={`p-2.5 rounded-xl border text-left transition-all flex flex-col gap-2 ${
                          theme === choice.id
                            ? 'border-zinc-900 ring-1 ring-zinc-900 bg-zinc-50'
                            : 'border-zinc-200 hover:border-zinc-400 bg-white'
                        }`}
                      >
                        <div
                          className={`w-full h-6 rounded-md border border-zinc-200 flex items-center justify-end p-1 ${choice.swatchBg}`}
                        >
                          <span className={`w-3 h-3 rounded-full border ${choice.swatchAccent}`} />
                        </div>
                        <span className="text-[11px] font-semibold text-zinc-800 leading-tight">
                          {choice.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Included Details */}
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 block mb-2">
                    {pb.optionsLabel}
                  </label>
                  <div className="space-y-2 text-xs text-zinc-700">
                    {[
                      {
                        checked: includeIngredients,
                        onChange: setIncludeIngredients,
                        label: pb.optIngredients,
                        disabled: false,
                      },
                      {
                        checked: includeBadges,
                        onChange: setIncludeBadges,
                        label: pb.optBadges,
                        disabled: false,
                      },
                      {
                        checked: includeNutrition,
                        onChange: setIncludeNutrition,
                        label: pb.optNutrition,
                        disabled: false,
                      },
                      {
                        checked: includePairings,
                        onChange: setIncludePairings,
                        label: pb.optPairings,
                        disabled: false,
                      },
                      {
                        checked: applyWatermark && watermarkAvailable,
                        onChange: setApplyWatermark,
                        label: pb.optWatermark,
                        disabled: !watermarkAvailable,
                      },
                      {
                        checked: includeQrCode,
                        onChange: setIncludeQrCode,
                        label: pb.optQrCode,
                        disabled: false,
                      },
                    ].map((opt, idx) => (
                      <label
                        key={idx}
                        className={`flex items-center gap-2.5 p-2 rounded-lg border border-zinc-100 bg-zinc-50/70 ${
                          opt.disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-zinc-100/70'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={opt.checked}
                          disabled={opt.disabled}
                          onChange={(e) => opt.onChange(e.target.checked)}
                          className="rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
                        />
                        <span className="font-medium">{opt.label}</span>
                      </label>
                    ))}
                  </div>

                  {includeQrCode && (
                    <div className="mt-2.5 p-3 rounded-xl border border-zinc-200 bg-zinc-50/80 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold min-w-0">
                          {isPublishingQr ? (
                            <>
                              <Loader2 size={13} className="animate-spin text-zinc-700 shrink-0" />
                              <span className="text-zinc-600 truncate">{pb.qrPublishing}</span>
                            </>
                          ) : trimmedCustomQrUrl ? (
                            <>
                              <QrCode size={13} className="text-zinc-900 shrink-0" />
                              <span className="text-zinc-800 truncate">{pb.qrCustomBadge}</span>
                            </>
                          ) : activeMenuId ? (
                            <>
                              <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />
                              <span className="text-emerald-800 truncate">{pb.qrReadyBadge}</span>
                            </>
                          ) : (
                            <>
                              <QrCode size={13} className="text-zinc-500 shrink-0" />
                              <span className="text-zinc-500 truncate">{pb.optQrCode}</span>
                            </>
                          )}
                        </div>

                        {!trimmedCustomQrUrl && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            {effectiveQrUrl && (
                              <a
                                href={effectiveQrUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={t.qrModal.previewTitle}
                                className="p-1 text-zinc-500 hover:text-zinc-900 rounded-md hover:bg-zinc-200/70 transition-colors"
                              >
                                <ExternalLink size={12} />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => void publishDigitalMenuForQr({ forceSync: true })}
                              disabled={isPublishingQr}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-zinc-200 hover:border-zinc-400 text-[10px] font-semibold text-zinc-700 transition-colors disabled:opacity-50"
                            >
                              <RefreshCw size={10} className={isPublishingQr ? 'animate-spin' : ''} />
                              <span>{activeMenuId ? pb.qrSyncBtn : pb.qrRetryBtn}</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {qrPublishError && !trimmedCustomQrUrl && (
                        <p className="text-[11px] text-amber-800 leading-snug">
                          {qrPublishError}
                        </p>
                      )}

                      <input
                        type="url"
                        value={customQrUrl}
                        onChange={(e) => setCustomQrUrl(e.target.value)}
                        placeholder={pb.qrCustomUrlPlaceholder}
                        className="w-full px-2.5 py-1.5 text-[11px] bg-white border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-zinc-900"
                      />
                    </div>
                  )}
                </div>

                {/* Primary Actions */}
                <div className="pt-2 space-y-2.5">
                  <button
                    type="button"
                    onClick={() => void handleDownloadPdf()}
                    disabled={isDownloading || dishes.length === 0}
                    className="w-full py-3 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all shadow-sm disabled:opacity-50"
                  >
                    {isDownloading ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        <span>{pb.downloadingPdfBtn}</span>
                      </>
                    ) : (
                      <>
                        <FileDown size={16} />
                        <span>{pb.downloadPdfBtn}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handlePrint()}
                    disabled={isPrinting || dishes.length === 0}
                    className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-zinc-50 text-zinc-800 border border-zinc-200 text-xs font-semibold flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                  >
                    {isPrinting ? (
                      <>
                        <Loader2 size={14} className="animate-spin" />
                        <span>{pb.printingBtn}</span>
                      </>
                    ) : (
                      <>
                        <Printer size={14} />
                        <span>{pb.printBtn}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Right Live Preview Panel */}
              <div className="lg:col-span-8 bg-zinc-100/85 p-5 sm:p-6 flex flex-col items-center justify-between gap-4 min-h-[460px]">
                <div className="w-full flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                        {pb.previewTitle}
                      </p>
                      {rendered?.hasQrCode && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-semibold text-emerald-700">
                          <QrCode size={11} />
                          <span>{trimmedCustomQrUrl ? pb.qrCustomBadge : pb.qrReadyBadge}</span>
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-600 mt-0.5">
                      {pb.statsSummary(dishes.length, photoCount, rendered?.pageCount || 1)}
                    </p>
                  </div>

                  {rendered && rendered.pageCount > 1 && (
                    <div className="flex items-center gap-1.5 bg-white border border-zinc-200 rounded-full px-2 py-1 shadow-2xs">
                      <button
                        type="button"
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        disabled={currentPage <= 1}
                        aria-label={pb.prevPageAria}
                        className="p-1 text-zinc-600 hover:text-zinc-900 disabled:opacity-35 rounded-full"
                      >
                        <ChevronLeft size={15} />
                      </button>
                      <span className="text-xs font-semibold text-zinc-700 px-2 tabular-nums">
                        {pb.pageCounter(currentPage, rendered.pageCount)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setCurrentPage((p) => Math.min(rendered.pageCount, p + 1))
                        }
                        disabled={currentPage >= rendered.pageCount}
                        aria-label={pb.nextPageAria}
                        className="p-1 text-zinc-600 hover:text-zinc-900 disabled:opacity-35 rounded-full"
                      >
                        <ChevronRight size={15} />
                      </button>
                    </div>
                  )}
                </div>

                {/* Page Sheet Frame */}
                <div className="relative flex-1 w-full flex items-center justify-center">
                  {activePageUrl ? (
                    <div className="relative max-h-[62vh] w-auto flex items-center justify-center">
                      <img
                        src={activePageUrl}
                        alt={pb.pageCounter(currentPage, rendered?.pageCount || 1)}
                        className="max-h-[62vh] w-auto rounded-lg shadow-xl border border-zinc-300/80 bg-white object-contain"
                      />
                      {isRendering && (
                        <div className="absolute inset-0 bg-white/55 backdrop-blur-[1px] rounded-lg flex items-center justify-center">
                          <div className="bg-white/95 border border-zinc-200 px-3.5 py-2 rounded-full shadow-md flex items-center gap-2 text-xs font-semibold text-zinc-700">
                            <Loader2 size={14} className="animate-spin" />
                            <span>{pb.renderingPreview}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="py-20 flex flex-col items-center justify-center gap-2.5 text-zinc-500 text-sm">
                      <Loader2 size={24} className="animate-spin text-zinc-800" />
                      <span>{pb.renderingPreview}</span>
                    </div>
                  )}
                </div>

                {/* Page Dots */}
                {rendered && rendered.pageCount > 1 && (
                  <div className="flex items-center gap-1.5 flex-wrap justify-center">
                    {rendered.pageDataUrls.map((_, idx) => {
                      const pageNum = idx + 1;
                      return (
                        <button
                          key={pageNum}
                          type="button"
                          onClick={() => setCurrentPage(pageNum)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all ${
                            currentPage === pageNum
                              ? 'bg-zinc-900 text-white'
                              : 'bg-white text-zinc-600 border border-zinc-200 hover:border-zinc-400'
                          }`}
                        >
                          {pageNum}
                        </button>
                      );
                    })}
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
