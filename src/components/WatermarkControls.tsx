/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState } from 'react';
import { ImagePlus, Stamp, Trash2, Type, Sparkles, AlertCircle } from 'lucide-react';
import { Language, TEXT } from '../i18n/translations';
import {
  hasWatermarkLogo,
  hasWatermarkText,
  isWatermarkActive,
  readAndOptimizeLogoFile,
  WatermarkMode,
  WatermarkPosition,
  WatermarkSettings,
  WatermarkSize,
} from '../utils/watermark';

interface WatermarkOverlayProps {
  settings: WatermarkSettings;
  compact?: boolean;
}

export const WatermarkOverlayPreview: React.FC<WatermarkOverlayProps> = ({
  settings,
  compact = false,
}) => {
  if (!isWatermarkActive(settings)) return null;

  const showText = hasWatermarkText(settings);
  const showLogo = hasWatermarkLogo(settings);

  const positionClassMap: Record<WatermarkPosition, string> = {
    'top-left': compact ? 'top-2.5 left-2.5' : 'top-3.5 left-3.5',
    'top-right': compact ? 'top-2.5 right-2.5' : 'top-3.5 right-3.5',
    'bottom-left': compact ? 'bottom-2.5 left-2.5' : 'bottom-3.5 left-3.5',
    'bottom-right': compact ? 'bottom-2.5 right-2.5' : 'bottom-3.5 right-3.5',
    center: 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2',
  };

  const sizeTextClass =
    settings.size === 'sm'
      ? compact
        ? 'text-[9px]'
        : 'text-[11px]'
      : settings.size === 'lg'
        ? compact
          ? 'text-[12px]'
          : 'text-sm'
        : compact
          ? 'text-[10px]'
          : 'text-xs';

  const pillPaddingClass =
    settings.size === 'sm'
      ? compact
        ? 'px-2 py-1 gap-1.5'
        : 'px-2.5 py-1 gap-1.5'
      : settings.size === 'lg'
        ? compact
          ? 'px-3 py-1.5 gap-2'
          : 'px-3.5 py-1.5 gap-2'
        : compact
          ? 'px-2.5 py-1 gap-1.5'
          : 'px-3 py-1.5 gap-2';

  const logoInPillClass =
    settings.size === 'sm'
      ? compact
        ? 'h-3.5 max-w-[28px]'
        : 'h-4 max-w-[36px]'
      : settings.size === 'lg'
        ? compact
          ? 'h-5 max-w-[44px]'
          : 'h-6 max-w-[54px]'
        : compact
          ? 'h-4 max-w-[34px]'
          : 'h-5 max-w-[44px]';

  const logoOnlyClass =
    settings.size === 'sm'
      ? compact
        ? 'max-h-7 max-w-[56px]'
        : 'max-h-10 max-w-[80px]'
      : settings.size === 'lg'
        ? compact
          ? 'max-h-11 max-w-[88px]'
          : 'max-h-16 max-w-[128px]'
        : compact
          ? 'max-h-9 max-w-[72px]'
          : 'max-h-12 max-w-[100px]';

  return (
    <div
      className={`pointer-events-none absolute z-10 max-w-[82%] ${positionClassMap[settings.position]}`}
      style={{ opacity: settings.opacity }}
    >
      {!showText && showLogo && settings.logoDataUrl ? (
        <img
          src={settings.logoDataUrl}
          alt=""
          className={`${logoOnlyClass} object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.5)]`}
        />
      ) : (
        <div
          className={`inline-flex items-center rounded-full bg-zinc-950/65 backdrop-blur-xs border border-white/25 text-white shadow-md max-w-full ${pillPaddingClass}`}
        >
          {showLogo && settings.logoDataUrl && (
            <img
              src={settings.logoDataUrl}
              alt=""
              className={`${logoInPillClass} object-contain shrink-0`}
            />
          )}
          {showText && (
            <span className={`font-semibold tracking-tight truncate ${sizeTextClass}`}>
              {settings.restaurantName.trim()}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

interface WatermarkControlsProps {
  lang: Language;
  settings: WatermarkSettings;
  onChange: (next: WatermarkSettings) => void;
}

export const WatermarkControls: React.FC<WatermarkControlsProps> = ({
  lang,
  settings,
  onChange,
}) => {
  const wt = TEXT[lang].watermark;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [isProcessingLogo, setIsProcessingLogo] = useState(false);

  const active = isWatermarkActive(settings);
  const needsTextInput = settings.mode === 'text' || settings.mode === 'both';
  const needsLogoInput = settings.mode === 'logo' || settings.mode === 'both';

  const handleToggleEnabled = () => {
    onChange({
      ...settings,
      enabled: !settings.enabled,
    });
  };

  const handleModeChange = (mode: WatermarkMode) => {
    setLogoError(null);
    onChange({
      ...settings,
      mode,
    });
  };

  const handleLogoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (!file) return;

    setLogoError(null);
    setIsProcessingLogo(true);
    try {
      const optimizedDataUrl = await readAndOptimizeLogoFile(file);
      onChange({
        ...settings,
        enabled: true,
        logoDataUrl: optimizedDataUrl,
      });
    } catch (err: any) {
      setLogoError(
        err?.message === 'INVALID_LOGO_TYPE' ? wt.invalidLogoType : wt.logoLoadError
      );
    } finally {
      setIsProcessingLogo(false);
    }
  };

  const positionOptions: Array<{ id: WatermarkPosition; label: string }> = [
    { id: 'top-left', label: wt.posTopLeft },
    { id: 'top-right', label: wt.posTopRight },
    { id: 'center', label: wt.posCenter },
    { id: 'bottom-left', label: wt.posBottomLeft },
    { id: 'bottom-right', label: wt.posBottomRight },
  ];

  const modeOptions: Array<{ id: WatermarkMode; label: string; icon: React.ReactNode }> = [
    { id: 'text', label: wt.modeText, icon: <Type size={12} /> },
    { id: 'logo', label: wt.modeLogo, icon: <ImagePlus size={12} /> },
    { id: 'both', label: wt.modeBoth, icon: <Sparkles size={12} /> },
  ];

  const sizeOptions: Array<{ id: WatermarkSize; label: string }> = [
    { id: 'sm', label: wt.sizeSm },
    { id: 'md', label: wt.sizeMd },
    { id: 'lg', label: wt.sizeLg },
  ];

  return (
    <section className="bg-white rounded-2xl p-6 shadow-sm border border-zinc-200">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <Stamp size={18} className="text-zinc-500 shrink-0" />
          <h2 className="font-semibold text-sm uppercase tracking-wider text-zinc-500 truncate">
            {wt.sectionTitle}
          </h2>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={settings.enabled}
          aria-label={wt.enableToggleLabel}
          onClick={handleToggleEnabled}
          className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors shrink-0 ${
            settings.enabled
              ? 'bg-zinc-900 text-white border-zinc-900'
              : 'bg-zinc-100 text-zinc-500 border-zinc-200 hover:border-zinc-300'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              active ? 'bg-emerald-400' : settings.enabled ? 'bg-amber-400' : 'bg-zinc-400'
            }`}
          />
          {settings.enabled ? wt.activeBadge : wt.offBadge}
        </button>
      </div>

      <p className="text-xs text-zinc-500 leading-relaxed mb-4">{wt.description}</p>

      {settings.enabled && (
        <div className="space-y-5 pt-2 border-t border-zinc-100">
          {/* Content Mode */}
          <div>
            <label className="text-xs font-bold text-zinc-400 uppercase mb-2 block">
              {wt.modeLabel}
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {modeOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleModeChange(opt.id)}
                  className={`py-2 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 border transition-all ${
                    settings.mode === opt.id
                      ? 'bg-zinc-900 text-white border-zinc-900'
                      : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400'
                  }`}
                >
                  {opt.icon}
                  <span className="truncate">{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Restaurant Name Input */}
          {needsTextInput && (
            <div>
              <label
                htmlFor="watermark-restaurant-name"
                className="text-xs font-bold text-zinc-400 uppercase mb-2 block"
              >
                {wt.restaurantNameLabel}
              </label>
              <input
                id="watermark-restaurant-name"
                type="text"
                value={settings.restaurantName}
                onChange={(e) =>
                  onChange({
                    ...settings,
                    restaurantName: e.target.value,
                  })
                }
                placeholder={wt.restaurantNamePlaceholder}
                maxLength={60}
                className="w-full px-3.5 py-2.5 bg-zinc-50 border border-zinc-200 rounded-xl text-sm text-zinc-900 placeholder:text-zinc-400 focus:ring-2 focus:ring-zinc-900 focus:border-transparent focus:outline-none"
              />
            </div>
          )}

          {/* Logo Upload */}
          {needsLogoInput && (
            <div>
              <label className="text-xs font-bold text-zinc-400 uppercase mb-2 block">
                {wt.logoLabel}
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={handleLogoFileSelected}
                className="hidden"
              />

              <div className="flex items-center gap-3">
                {settings.logoDataUrl ? (
                  <div className="w-14 h-14 rounded-xl border border-zinc-200 bg-zinc-900/90 p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                    <img
                      src={settings.logoDataUrl}
                      alt={wt.logoLabel}
                      className="max-w-full max-h-full object-contain"
                    />
                  </div>
                ) : null}

                <div className="flex-1 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isProcessingLogo}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-zinc-100 hover:bg-zinc-200 text-zinc-800 transition-colors disabled:opacity-50"
                  >
                    <ImagePlus size={14} />
                    {settings.logoDataUrl ? wt.replaceLogoBtn : wt.uploadLogoBtn}
                  </button>

                  {settings.logoDataUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...settings,
                          logoDataUrl: null,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors"
                    >
                      <Trash2 size={13} />
                      {wt.removeLogoBtn}
                    </button>
                  )}
                </div>
              </div>

              <p className="text-[11px] text-zinc-400 mt-1.5">{wt.logoHint}</p>

              {logoError && (
                <p className="mt-2 text-xs text-red-600 flex items-center gap-1.5">
                  <AlertCircle size={13} className="shrink-0" />
                  <span>{logoError}</span>
                </p>
              )}
            </div>
          )}

          {/* Placement */}
          <div>
            <label className="text-xs font-bold text-zinc-400 uppercase mb-2 block">
              {wt.positionLabel}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {positionOptions.map((pos) => (
                <button
                  key={pos.id}
                  type="button"
                  onClick={() =>
                    onChange({
                      ...settings,
                      position: pos.id,
                    })
                  }
                  className={`py-1.5 px-2.5 rounded-lg text-[11px] font-semibold border transition-all truncate ${
                    settings.position === pos.id
                      ? 'bg-zinc-900 text-white border-zinc-900'
                      : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400'
                  }`}
                >
                  {pos.label}
                </button>
              ))}
            </div>
          </div>

          {/* Size & Opacity */}
          <div className="grid grid-cols-2 gap-4 items-end">
            <div>
              <label className="text-xs font-bold text-zinc-400 uppercase mb-2 block">
                {wt.sizeLabel}
              </label>
              <div className="flex gap-1.5">
                {sizeOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...settings,
                        size: opt.id,
                      })
                    }
                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                      settings.size === opt.id
                        ? 'bg-zinc-900 text-white border-zinc-900'
                        : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="watermark-opacity-range"
                  className="text-xs font-bold text-zinc-400 uppercase"
                >
                  {wt.opacityLabel}
                </label>
                <span className="text-[11px] font-bold text-zinc-700">
                  {Math.round(settings.opacity * 100)}%
                </span>
              </div>
              <input
                id="watermark-opacity-range"
                type="range"
                min={25}
                max={100}
                step={5}
                value={Math.round(settings.opacity * 100)}
                onChange={(e) =>
                  onChange({
                    ...settings,
                    opacity: Number(e.target.value) / 100,
                  })
                }
                className="w-full accent-zinc-900 cursor-pointer"
              />
            </div>
          </div>

          {/* Live Preview */}
          <div>
            <label className="text-xs font-bold text-zinc-400 uppercase mb-2 block">
              {wt.previewLabel}
            </label>
            <div className="relative h-28 rounded-xl overflow-hidden border border-zinc-200 bg-gradient-to-br from-stone-800 via-amber-900/75 to-zinc-900 flex items-center justify-center">
              <div className="w-16 h-16 rounded-full border-2 border-amber-200/20 bg-amber-100/10 flex items-center justify-center">
                <span className="text-[10px] font-medium text-amber-100/50 text-center px-2">
                  {wt.previewSampleDish}
                </span>
              </div>
              {active ? (
                <WatermarkOverlayPreview settings={settings} compact />
              ) : (
                <div className="absolute inset-0 bg-black/35 flex items-center justify-center p-4 text-center">
                  <p className="text-[11px] text-white/85 font-medium leading-snug">
                    {wt.previewEmptyHint}
                  </p>
                </div>
              )}
            </div>
            {!active && (
              <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-2.5 py-1.5 mt-2">
                {wt.missingConfigHint}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
