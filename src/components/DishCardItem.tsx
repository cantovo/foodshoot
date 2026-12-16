/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Cloud,
  CloudUpload,
  Columns2,
  Download,
  ExternalLink,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Loader2,
  Maximize2,
  Pencil,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Square,
  Tag,
  Wine,
} from 'lucide-react';
import { motion } from 'motion/react';
import { BeveragePairing, NutritionEstimate } from '../services/googleSheets';
import {
  getAllergenLabel,
  getCategoryLabel,
  getDietaryTagLabel,
  Language,
  TEXT,
} from '../i18n/translations';
import {
  AllergenBadge,
  BeveragePairingCard,
  DietaryBadge,
  NutritionBadges,
  SpiceLevelIndicator,
} from './MenuBadges';
import { IngredientEditor } from './IngredientEditor';
import { WatermarkOverlayPreview } from './WatermarkControls';
import { WatermarkSettings } from '../utils/watermark';

export type DishCardView = 'minimalist' | 'grid' | 'compact';

export const DISH_VIEW_STORAGE_KEY = 'vfp_dish_card_view_v1';

const CARD_LAYOUT_TRANSITION = {
  layout: {
    type: 'spring' as const,
    stiffness: 350,
    damping: 30,
    mass: 0.85,
  },
  opacity: { duration: 0.2, ease: 'easeOut' as const },
  scale: { duration: 0.22, ease: [0.22, 1, 0.36, 1] as const },
  y: { duration: 0.24, ease: [0.22, 1, 0.36, 1] as const },
};

const CARD_MOTION_INITIAL = { opacity: 0, scale: 0.96, y: 12 };
const CARD_MOTION_ANIMATE = { opacity: 1, scale: 1, y: 0 };
const CARD_MOTION_EXIT = { opacity: 0, scale: 0.94, y: -6 };

export function loadDishCardView(): DishCardView {
  if (typeof window === 'undefined') return 'grid';
  try {
    const saved = localStorage.getItem(DISH_VIEW_STORAGE_KEY);
    if (saved === 'minimalist' || saved === 'grid' || saved === 'compact') {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return 'grid';
}

export function persistDishCardView(view: DishCardView): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(DISH_VIEW_STORAGE_KEY, view);
  } catch {
    // Ignore storage errors
  }
}

export interface DishCardData {
  id: string;
  name: string;
  description: string;
  price?: string;
  category?: string;
  dietaryTags?: string[];
  allergens?: string[];
  spiceLevel?: number;
  pairing?: BeveragePairing;
  isSuggestingPairing?: boolean;
  ingredients?: string[];
  nutrition?: NutritionEstimate;
  isEstimatingNutrition?: boolean;
  imageUrl?: string;
  shotsByStyle?: Record<string, { imageUrl: string } | undefined>;
  isGenerating?: boolean;
  error?: string;
  driveFileId?: string;
  driveFileUrl?: string;
  isSavingToDrive?: boolean;
}

interface DishCardViewSwitcherProps {
  value: DishCardView;
  onChange: (next: DishCardView) => void;
  lang?: Language;
  variant?: 'toolbar' | 'sidebar';
}

export const DishCardViewSwitcher: React.FC<DishCardViewSwitcherProps> = ({
  value,
  onChange,
  lang = 'en' as Language,
  variant = 'toolbar',
}) => {
  const t = TEXT[lang];
  const options: Array<{ id: DishCardView; label: string; Icon: React.ComponentType<{ size?: number }> }> = [
    { id: 'minimalist', label: t.cardViewMinimalist, Icon: Square },
    { id: 'grid', label: t.cardViewGrid, Icon: LayoutGrid },
    { id: 'compact', label: t.cardViewCompact, Icon: List },
  ];

  if (variant === 'sidebar') {
    return (
      <div className="grid grid-cols-1 gap-2">
        {options.map(({ id, label, Icon }) => {
          const active = value === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              aria-pressed={active}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2.5 transition-all border ${
                active
                  ? 'bg-zinc-900 text-white border-zinc-900 shadow-sm'
                  : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400'
              }`}
            >
              <Icon size={14} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label={t.cardViewLabel}
      className="inline-flex items-center bg-zinc-100 p-1 rounded-full border border-zinc-200"
    >
      {options.map(({ id, label, Icon }) => {
        const active = value === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            aria-pressed={active}
            title={label}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all ${
              active
                ? 'bg-zinc-900 text-white shadow-xs'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <Icon size={12} />
            <span className="hidden sm:inline">{label}</span>
          </button>
        );
      })}
    </div>
  );
};

interface DishCardItemProps {
  dish: DishCardData;
  viewMode: DishCardView;
  lang?: Language;
  watermarkSettings: WatermarkSettings;
  editingPriceId: string | null;
  priceDraft: string;
  editingIngredientsDishId: string | null;
  editingTagsDishId: string | null;
  editingAllergensDishId: string | null;
  coreCategories: readonly string[];
  coreDietaryTags: readonly string[];
  coreAllergens: readonly string[];
  onStartEditPrice: (dish: DishCardData) => void;
  onSavePrice: (dishId: string) => void;
  onCancelEditPrice: () => void;
  onPriceDraftChange: (value: string) => void;
  onUpdateCategory: (dishId: string, category: string) => void;
  onToggleEditIngredients: (dishId: string) => void;
  onUpdateIngredients: (dishId: string, next: string[]) => void;
  onToggleEditTags: (dishId: string) => void;
  onToggleDietaryTag: (dishId: string, tag: string) => void;
  onToggleEditAllergens: (dishId: string) => void;
  onToggleAllergen: (dishId: string, allergen: string) => void;
  onUpdateSpiceLevel: (dishId: string, level: number) => void;
  onSuggestPairing: (dish: DishCardData) => void;
  onEstimateNutrition: (dish: DishCardData) => void;
  onGenerateImage: (dishId: string) => void;
  onDownloadImage: (imageUrl: string, fileName: string) => void;
  onSaveToDrive: (dishId: string) => void;
  onOpenCompare: (dish: DishCardData) => void;
  onOpenPreview: (dishId: string) => void;
  isSelected?: boolean;
  isSelectionMode?: boolean;
  onToggleSelect?: (dishId: string) => void;
}

export const DishCardItem = React.forwardRef<HTMLDivElement, DishCardItemProps>(
  (
    {
      dish,
      viewMode,
      lang = 'en' as Language,
      watermarkSettings,
      editingPriceId,
      priceDraft,
      editingIngredientsDishId,
      editingTagsDishId,
      editingAllergensDishId,
      coreCategories,
      coreDietaryTags,
      coreAllergens,
      onStartEditPrice,
      onSavePrice,
      onCancelEditPrice,
      onPriceDraftChange,
      onUpdateCategory,
      onToggleEditIngredients,
      onUpdateIngredients,
      onToggleEditTags,
      onToggleDietaryTag,
      onToggleEditAllergens,
      onToggleAllergen,
      onUpdateSpiceLevel,
      onSuggestPairing,
      onEstimateNutrition,
      onGenerateImage,
      onDownloadImage,
      onSaveToDrive,
      onOpenCompare,
      onOpenPreview,
      isSelected = false,
      isSelectionMode = false,
      onToggleSelect,
    },
    ref
  ) => {
  const t = TEXT[lang];
  const safeFileName = `${dish.name.replace(/[/\\?%*:|"<>]/g, '-')}.png`;
  const styleShotCount = Object.keys(dish.shotsByStyle || {}).length;

  const renderSelectionCheckbox = (positionClass: string) => {
    if (!onToggleSelect) return null;
    const ariaLabel = isSelected
      ? t.bulkTagging.deselectDishAria(dish.name)
      : t.bulkTagging.selectDishAria(dish.name);
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleSelect(dish.id);
        }}
        aria-pressed={isSelected}
        aria-label={ariaLabel}
        title={ariaLabel}
        className={`${positionClass} z-30 w-7 h-7 rounded-lg border-2 flex items-center justify-center transition-all shadow-sm ${
          isSelected
            ? 'bg-zinc-900 border-zinc-900 text-white opacity-100'
            : isSelectionMode
              ? 'bg-white/95 border-zinc-400 text-transparent hover:border-zinc-900 opacity-100'
              : 'bg-white/90 border-zinc-300 text-transparent hover:border-zinc-900 opacity-0 group-hover:opacity-100 focus:opacity-100'
        }`}
      >
        <Check size={14} strokeWidth={3} className={isSelected ? 'opacity-100' : 'opacity-0'} />
      </button>
    );
  };

  const renderPriceControl = (minimal = false) => {
    if (editingPriceId === dish.id) {
      return (
        <div className="flex items-center gap-1 shrink-0">
          <input
            type="text"
            value={priceDraft}
            onChange={(e) => onPriceDraftChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onSavePrice(dish.id);
              if (e.key === 'Escape') onCancelEditPrice();
            }}
            placeholder={t.pricePlaceholder}
            autoFocus
            className="w-20 px-2 py-1 text-xs font-semibold border border-zinc-300 rounded-md bg-zinc-50 focus:outline-none focus:ring-2 focus:ring-zinc-900"
          />
          <button
            type="button"
            onClick={() => onSavePrice(dish.id)}
            title={t.savePriceTitle}
            className="p-1 text-emerald-700 hover:bg-emerald-50 rounded"
          >
            <Check size={14} />
          </button>
        </div>
      );
    }

    if (dish.price) {
      return (
        <button
          type="button"
          onClick={() => onStartEditPrice(dish)}
          title={t.editPriceTitle}
          className={
            minimal
              ? 'inline-flex items-center gap-1 text-sm font-semibold text-zinc-900 hover:text-zinc-600 shrink-0 transition-colors tabular-nums'
              : 'inline-flex items-center gap-1 bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-bold px-2.5 py-1 rounded-full shrink-0 transition-colors'
          }
        >
          <span>{dish.price}</span>
          <Pencil size={10} className="text-zinc-400" />
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={() => onStartEditPrice(dish)}
        title={t.addPriceTitle}
        className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-zinc-700 px-2 py-0.5 rounded-full border border-dashed border-zinc-200 hover:border-zinc-400 shrink-0 transition-colors"
      >
        <Tag size={10} />
        {t.addPriceBtn}
      </button>
    );
  };

  const renderCategorySelect = (minimal = false) => (
    <select
      aria-label={dish.name}
      value={dish.category || 'Entrees'}
      onChange={(e) => onUpdateCategory(dish.id, e.target.value)}
      className={
        minimal
          ? 'text-[10px] font-semibold uppercase tracking-widest text-zinc-500 bg-transparent hover:text-zinc-900 border-b border-zinc-200 py-0.5 pr-1 focus:outline-none cursor-pointer transition-colors'
          : 'text-[10px] font-bold uppercase tracking-wider text-zinc-500 bg-zinc-100 hover:bg-zinc-200/80 border border-zinc-200 rounded-md px-2 py-0.5 focus:outline-none focus:ring-2 focus:ring-zinc-900 cursor-pointer transition-colors'
      }
    >
      {Array.from(new Set([...coreCategories, dish.category || 'Entrees'])).map((cat) => (
        <option key={cat} value={cat}>
          {getCategoryLabel(cat, lang)}
        </option>
      ))}
    </select>
  );

  const renderDietarySection = () => (
    <>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        {(dish.dietaryTags || []).map((tag) => (
          <DietaryBadge
            key={tag}
            tag={tag}
            lang={lang}
            onRemove={
              editingTagsDishId === dish.id
                ? () => onToggleDietaryTag(dish.id, tag)
                : undefined
            }
          />
        ))}

        <button
          type="button"
          onClick={() => onToggleEditTags(dish.id)}
          title={t.editDietaryTagsTitle}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold text-zinc-400 hover:text-zinc-700 border border-dashed border-zinc-200 hover:border-zinc-400 transition-colors"
        >
          {editingTagsDishId === dish.id ? (
            <>
              <Check size={10} />
              {t.doneBtn}
            </>
          ) : (
            <>
              <Pencil size={9} />
              {(dish.dietaryTags || []).length > 0 ? t.tagsBtn : t.addDietaryTagBtn}
            </>
          )}
        </button>
      </div>

      {editingTagsDishId === dish.id && (
        <div className="mt-2 p-2.5 bg-zinc-50 border border-zinc-200 rounded-xl flex flex-wrap gap-1.5">
          {coreDietaryTags.map((tag) => {
            const active = (dish.dietaryTags || []).includes(tag);
            return (
              <button
                key={tag}
                type="button"
                onClick={() => onToggleDietaryTag(dish.id, tag)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                  active
                    ? 'bg-zinc-900 text-white border-zinc-900'
                    : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400'
                }`}
              >
                {active ? '✓ ' : '+ '}
                {getDietaryTagLabel(tag, lang)}
              </button>
            );
          })}
        </div>
      )}
    </>
  );

  const renderAllergensSection = () => {
    const allergens = dish.allergens || [];
    const isEditing = editingAllergensDishId === dish.id;
    return (
      <>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {allergens.length > 0 && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-800 mr-0.5">
              <ShieldAlert size={11} className="shrink-0" />
              <span>{t.allergensLabel}:</span>
            </span>
          )}
          {allergens.map((allergen) => (
            <AllergenBadge
              key={allergen}
              allergen={allergen}
              lang={lang}
              onRemove={isEditing ? () => onToggleAllergen(dish.id, allergen) : undefined}
            />
          ))}

          <button
            type="button"
            onClick={() => onToggleEditAllergens(dish.id)}
            title={t.editAllergensTitle}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold text-amber-700/80 hover:text-amber-900 border border-dashed border-amber-200 hover:border-amber-400 transition-colors"
          >
            {isEditing ? (
              <>
                <Check size={10} />
                {t.doneBtn}
              </>
            ) : (
              <>
                <ShieldAlert size={10} />
                {allergens.length > 0 ? t.editIngredientsBtn : t.addAllergenBtn}
              </>
            )}
          </button>
        </div>

        {isEditing && (
          <div className="mt-2 p-2.5 bg-amber-50/60 border border-amber-200 rounded-xl flex flex-wrap gap-1.5">
            {coreAllergens.map((allergen) => {
              const active = allergens.includes(allergen);
              return (
                <button
                  key={allergen}
                  type="button"
                  onClick={() => onToggleAllergen(dish.id, allergen)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                    active
                      ? 'bg-amber-900 text-white border-amber-900'
                      : 'bg-white text-amber-900 border-amber-200 hover:border-amber-400'
                  }`}
                >
                  {active ? '✓ ' : '+ '}
                  {getAllergenLabel(allergen, lang)}
                </button>
              );
            })}
          </div>
        )}
      </>
    );
  };

  const renderSpiceSection = () => (
    <div className="mt-2">
      <SpiceLevelIndicator
        spiceLevel={dish.spiceLevel}
        lang={lang}
        onChange={(level) => onUpdateSpiceLevel(dish.id, level)}
      />
    </div>
  );

  const renderNutritionSection = () => (
    <div className="mt-2.5 pt-2.5 border-t border-zinc-100">
      {dish.isEstimatingNutrition ? (
        <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
          <Loader2 size={12} className="animate-spin" />
          <span>{t.estimatingNutrition}</span>
        </div>
      ) : dish.nutrition ? (
        <NutritionBadges nutrition={dish.nutrition} lang={lang} />
      ) : (
        <button
          type="button"
          onClick={() => onEstimateNutrition(dish)}
          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500 hover:text-zinc-900 transition-colors"
        >
          <Sparkles size={12} />
          {t.estimateNutritionBtn}
        </button>
      )}
    </div>
  );

  const renderPairingSection = (compact = false) => (
    <div className={compact ? 'mt-1.5' : 'mt-2.5'}>
      {dish.isSuggestingPairing ? (
        <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-rose-700/80">
          <Loader2 size={12} className="animate-spin" />
          <span>{t.suggestingPairing}</span>
        </div>
      ) : dish.pairing ? (
        <BeveragePairingCard
          pairing={dish.pairing}
          lang={lang}
          compact={compact}
          onRefresh={() => onSuggestPairing(dish)}
        />
      ) : (
        <button
          type="button"
          onClick={() => onSuggestPairing(dish)}
          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-rose-800/80 hover:text-rose-950 transition-colors"
        >
          <Wine size={12} />
          {t.suggestPairingBtn}
        </button>
      )}
    </div>
  );

  // =========================================================================
  // 1. COMPACT LIST VIEW
  // =========================================================================
  if (viewMode === 'compact') {
    return (
      <motion.div
        ref={ref}
        layout
        layoutId={`dish-card-${dish.id}`}
        initial={CARD_MOTION_INITIAL}
        animate={CARD_MOTION_ANIMATE}
        exit={CARD_MOTION_EXIT}
        transition={CARD_LAYOUT_TRANSITION}
        className={`group rounded-xl border shadow-2xs hover:shadow-md transition-[border-color,box-shadow,background-color] duration-200 p-3.5 flex flex-col sm:flex-row gap-4 items-start will-change-transform ${
          isSelected
            ? 'bg-zinc-50/60 border-zinc-900 ring-2 ring-zinc-900/90'
            : 'bg-white border-zinc-200 hover:border-zinc-300'
        }`}
      >
        {/* Compact Thumbnail */}
        <div className="w-full sm:w-28 h-44 sm:h-28 rounded-xl relative bg-zinc-100 overflow-hidden shrink-0">
          {renderSelectionCheckbox('absolute top-2 left-2')}
          {dish.imageUrl ? (
            <>
              <img
                src={dish.imageUrl}
                alt={dish.name}
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 cursor-pointer"
                referrerPolicy="no-referrer"
                onClick={() => onOpenPreview(dish.id)}
              />
              <WatermarkOverlayPreview settings={watermarkSettings} compact />
              <button
                type="button"
                onClick={() => onOpenPreview(dish.id)}
                title={t.previewFullscreenTitle}
                className="absolute bottom-1.5 right-1.5 z-20 p-1.5 rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity hover:bg-black/80"
              >
                <Maximize2 size={12} />
              </button>
            </>
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-2 text-center">
              {dish.isGenerating ? (
                <Loader2 className="animate-spin text-zinc-900" size={22} />
              ) : (
                <button
                  type="button"
                  onClick={() => onGenerateImage(dish.id)}
                  className="flex flex-col items-center gap-1.5 text-[10px] font-bold text-zinc-700 hover:text-zinc-950"
                >
                  <div className="w-8 h-8 rounded-full bg-zinc-900 text-white flex items-center justify-center shadow-sm">
                    <ImageIcon size={14} />
                  </div>
                  <span>{t.generatePhotoBtn}</span>
                </button>
              )}
            </div>
          )}
          {dish.error && (
            <div className="absolute bottom-0 inset-x-0 bg-red-500 text-white text-[9px] font-bold py-1 px-2 flex items-center gap-1">
              <AlertCircle size={10} />
              <span className="truncate">{dish.error}</span>
            </div>
          )}
        </div>

        {/* Compact Row Content */}
        <div className="flex-1 min-w-0 w-full space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <h4 className="font-bold text-sm text-zinc-900 leading-tight">{dish.name}</h4>
              {dish.imageUrl && <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />}
              {renderCategorySelect(false)}
              {renderPriceControl(false)}
            </div>

            {/* Compact Quick Actions */}
            <div className="flex items-center gap-1 shrink-0">
              {dish.imageUrl && (
                <>
                  <button
                    type="button"
                    onClick={() => onDownloadImage(dish.imageUrl!, safeFileName)}
                    title={t.downloadPngTitle}
                    className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors"
                  >
                    <Download size={14} />
                  </button>
                  {dish.driveFileUrl ? (
                    <a
                      href={dish.driveFileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={t.viewInDriveBtn}
                      className="p-1.5 rounded-lg text-emerald-700 hover:text-emerald-900 hover:bg-emerald-50 transition-colors"
                    >
                      <Cloud size={14} />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSaveToDrive(dish.id)}
                      disabled={dish.isSavingToDrive}
                      title={t.saveToDriveTitle}
                      className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors disabled:opacity-50"
                    >
                      {dish.isSavingToDrive ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <CloudUpload size={14} />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onGenerateImage(dish.id)}
                    disabled={dish.isGenerating}
                    title={t.reshootBtn}
                    className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors disabled:opacity-50"
                  >
                    <RefreshCw size={14} />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => onOpenCompare(dish)}
                title={t.compareStylesTitle}
                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors"
              >
                <Columns2 size={14} />
              </button>
            </div>
          </div>

          <p className="text-xs text-zinc-500 line-clamp-1 italic">{dish.description}</p>

          <IngredientEditor
            ingredients={dish.ingredients}
            isEditing={editingIngredientsDishId === dish.id}
            onToggleEdit={() => onToggleEditIngredients(dish.id)}
            onChange={(next) => onUpdateIngredients(dish.id, next)}
            lang={lang}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex-1 min-w-[200px]">
              {renderDietarySection()}
              {renderAllergensSection()}
              {renderSpiceSection()}
            </div>
            <div className="shrink-0">
              {dish.isEstimatingNutrition ? (
                <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
                  <Loader2 size={11} className="animate-spin" />
                  {t.estimatingNutrition}
                </span>
              ) : dish.nutrition ? (
                <NutritionBadges nutrition={dish.nutrition} lang={lang} />
              ) : (
                <button
                  type="button"
                  onClick={() => onEstimateNutrition(dish)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-500 hover:text-zinc-900"
                >
                  <Sparkles size={11} />
                  {t.estimateNutritionBtn}
                </button>
              )}
            </div>
          </div>

          {renderPairingSection(true)}
        </div>
      </motion.div>
    );
  }

  // =========================================================================
  // 2. MODERN MINIMALIST VIEW
  // =========================================================================
  if (viewMode === 'minimalist') {
    return (
      <motion.div
        ref={ref}
        layout
        layoutId={`dish-card-${dish.id}`}
        initial={CARD_MOTION_INITIAL}
        animate={CARD_MOTION_ANIMATE}
        exit={CARD_MOTION_EXIT}
        transition={CARD_LAYOUT_TRANSITION}
        className={`group bg-white rounded-3xl overflow-hidden border shadow-xs hover:shadow-xl hover:shadow-zinc-200/50 transition-[border-color,box-shadow,background-color] duration-300 flex flex-col will-change-transform ${
          isSelected ? 'border-zinc-900 ring-2 ring-zinc-900/90' : 'border-zinc-100'
        }`}
      >
        <div className="aspect-4/3 relative bg-zinc-50 overflow-hidden">
          {renderSelectionCheckbox('absolute top-3 left-3')}
          {dish.imageUrl ? (
            <>
              <img
                src={dish.imageUrl}
                alt={dish.name}
                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                referrerPolicy="no-referrer"
              />
              <WatermarkOverlayPreview settings={watermarkSettings} compact />
              <div className="absolute inset-0 z-20 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => onDownloadImage(dish.imageUrl!, safeFileName)}
                  title={t.downloadPngTitle}
                  className="p-2.5 bg-white/95 rounded-full text-zinc-900 hover:scale-110 transition-transform shadow-lg"
                >
                  <Download size={17} />
                </button>
                <button
                  type="button"
                  onClick={() => onSaveToDrive(dish.id)}
                  disabled={dish.isSavingToDrive}
                  title={dish.driveFileId ? t.savedToDriveReuploadTitle : t.saveToDriveTitle}
                  className="p-2.5 bg-white/95 rounded-full text-zinc-900 hover:scale-110 transition-transform shadow-lg disabled:opacity-60"
                >
                  {dish.isSavingToDrive ? (
                    <Loader2 size={17} className="animate-spin" />
                  ) : (
                    <CloudUpload size={17} />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenCompare(dish)}
                  title={t.compareStylesTitle}
                  className="p-2.5 bg-white/95 rounded-full text-zinc-900 hover:scale-110 transition-transform shadow-lg"
                >
                  <Columns2 size={17} />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPreview(dish.id)}
                  title={t.previewFullscreenTitle}
                  className="p-2.5 bg-white/95 rounded-full text-zinc-900 hover:scale-110 transition-transform shadow-lg"
                >
                  <Maximize2 size={17} />
                </button>
              </div>
            </>
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
              {dish.isGenerating ? (
                <div className="flex flex-col items-center gap-3">
                  <Loader2 className="animate-spin text-zinc-900" size={28} />
                  <p className="text-[11px] font-semibold text-zinc-600 uppercase tracking-widest">
                    {t.capturingLabel}
                  </p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onGenerateImage(dish.id)}
                  className="text-xs font-semibold bg-zinc-900 text-white px-5 py-2.5 rounded-full hover:bg-zinc-800 transition-all shadow-sm"
                >
                  {t.generatePhotoBtn}
                </button>
              )}
            </div>
          )}
          {dish.error && (
            <div className="absolute bottom-0 inset-x-0 bg-red-500 text-white text-[10px] font-bold py-2 px-4 flex items-center gap-2">
              <AlertCircle size={12} />
              <span className="truncate">{dish.error}</span>
            </div>
          )}
        </div>

        <div className="p-6 flex-1 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              {renderCategorySelect(true)}
              {dish.imageUrl && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-600">
                  <CheckCircle2 size={12} />
                </span>
              )}
            </div>

            <div className="flex items-baseline justify-between gap-3">
              <h4 className="text-lg font-medium tracking-tight text-zinc-900 leading-snug">
                {dish.name}
              </h4>
              {renderPriceControl(true)}
            </div>

            <p className="text-xs text-zinc-500 leading-relaxed line-clamp-2">
              {dish.description}
            </p>

            <div className="pt-2 border-t border-zinc-100">
              <IngredientEditor
                ingredients={dish.ingredients}
                isEditing={editingIngredientsDishId === dish.id}
                onToggleEdit={() => onToggleEditIngredients(dish.id)}
                onChange={(next) => onUpdateIngredients(dish.id, next)}
                lang={lang}
              />
            </div>

            {renderDietarySection()}
            {renderAllergensSection()}
            {renderSpiceSection()}
            {renderPairingSection(false)}
            {renderNutritionSection()}
          </div>

          <div className="pt-3 border-t border-zinc-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              {dish.imageUrl ? (
                dish.driveFileUrl ? (
                  <a
                    href={dish.driveFileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 hover:text-emerald-900"
                  >
                    <Cloud size={13} />
                    {t.savedToDriveLabel}
                    <ExternalLink size={11} />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSaveToDrive(dish.id)}
                    disabled={dish.isSavingToDrive}
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 hover:text-zinc-900 disabled:opacity-50"
                  >
                    {dish.isSavingToDrive ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <CloudUpload size={13} />
                    )}
                    {dish.isSavingToDrive ? t.savingToDriveLabel : t.saveToDriveBtn}
                  </button>
                )
              ) : (
                <span className="text-[11px] text-zinc-400">{t.readyToShoot}</span>
              )}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onOpenCompare(dish)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-900 transition-colors"
              >
                <Columns2 size={12} />
                <span>
                  {t.compareBtn}
                  {styleShotCount > 1 ? ` (${styleShotCount})` : ''}
                </span>
              </button>

              {dish.imageUrl && (
                <button
                  type="button"
                  onClick={() => onGenerateImage(dish.id)}
                  disabled={dish.isGenerating}
                  className="text-[11px] font-medium text-zinc-400 hover:text-zinc-800 transition-colors"
                >
                  {t.reshootBtn}
                </button>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    );
  }

  // =========================================================================
  // 3. CARD GRID VIEW (Default)
  // =========================================================================
  return (
    <motion.div
      ref={ref}
      layout
      layoutId={`dish-card-${dish.id}`}
      initial={CARD_MOTION_INITIAL}
      animate={CARD_MOTION_ANIMATE}
      exit={CARD_MOTION_EXIT}
      transition={CARD_LAYOUT_TRANSITION}
      className={`group bg-white rounded-2xl overflow-hidden border shadow-sm hover:shadow-xl hover:shadow-zinc-200/50 transition-[border-color,box-shadow,background-color] duration-300 flex flex-col will-change-transform ${
        isSelected ? 'border-zinc-900 ring-2 ring-zinc-900/90' : 'border-zinc-200'
      }`}
    >
      <div className="aspect-square relative bg-zinc-100 overflow-hidden">
        {renderSelectionCheckbox('absolute top-3 left-3')}
        {dish.imageUrl ? (
          <>
            <img
              src={dish.imageUrl}
              alt={dish.name}
              className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
              referrerPolicy="no-referrer"
            />
            <WatermarkOverlayPreview settings={watermarkSettings} compact />
            <div className="absolute inset-0 z-20 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onDownloadImage(dish.imageUrl!, safeFileName)}
                title={t.downloadPngTitle}
                className="p-2.5 bg-white rounded-full text-zinc-900 hover:scale-110 transition-transform shadow-lg"
              >
                <Download size={18} />
              </button>
              <button
                type="button"
                onClick={() => onSaveToDrive(dish.id)}
                disabled={dish.isSavingToDrive}
                title={dish.driveFileId ? t.savedToDriveReuploadTitle : t.saveToDriveTitle}
                className="p-2.5 bg-white rounded-full text-zinc-900 hover:scale-110 transition-transform shadow-lg disabled:opacity-60"
              >
                {dish.isSavingToDrive ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <CloudUpload size={18} />
                )}
              </button>
              <button
                type="button"
                onClick={() => onOpenCompare(dish)}
                title={t.compareStylesTitle}
                className="p-2.5 bg-white rounded-full text-zinc-900 hover:scale-110 transition-transform shadow-lg"
              >
                <Columns2 size={18} />
              </button>
              <button
                type="button"
                onClick={() => onOpenPreview(dish.id)}
                title={t.previewFullscreenTitle}
                className="p-2.5 bg-white rounded-full text-zinc-900 hover:scale-110 transition-transform shadow-lg"
              >
                <Maximize2 size={18} />
              </button>
            </div>
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center">
            {dish.isGenerating ? (
              <div className="flex flex-col items-center gap-4">
                <div className="relative">
                  <Loader2 className="animate-spin text-zinc-900" size={32} />
                  <div className="absolute inset-0 bg-zinc-900/10 rounded-full blur-xl animate-pulse" />
                </div>
                <p className="text-xs font-bold text-zinc-900 uppercase tracking-widest animate-pulse">
                  {t.capturingLabel}
                </p>
              </div>
            ) : (
              <>
                <ImageIcon className="text-zinc-300 mb-4" size={32} />
                <button
                  type="button"
                  onClick={() => onGenerateImage(dish.id)}
                  className="text-xs font-bold bg-zinc-900 text-white px-6 py-2.5 rounded-full hover:bg-zinc-800 transition-all shadow-lg shadow-zinc-200"
                >
                  {t.generatePhotoBtn}
                </button>
              </>
            )}
          </div>
        )}
        {dish.error && (
          <div className="absolute bottom-0 inset-x-0 bg-red-500 text-white text-[10px] font-bold py-2 px-4 flex items-center gap-2">
            <AlertCircle size={12} />
            <span className="truncate">{dish.error}</span>
          </div>
        )}
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div>
          <div className="flex items-start justify-between gap-3 mb-2">
            <div className="flex items-center gap-2 min-w-0">
              <h4 className="font-bold text-zinc-900 leading-tight">{dish.name}</h4>
              {dish.imageUrl && <CheckCircle2 size={16} className="text-emerald-500 shrink-0" />}
            </div>
            {renderPriceControl(false)}
          </div>

          <div className="mb-2 flex items-center justify-between gap-2">
            {renderCategorySelect(false)}
          </div>

          <p className="text-xs text-zinc-500 leading-relaxed line-clamp-2 italic">
            {dish.description}
          </p>

          <div className="mt-3 pt-2.5 border-t border-zinc-100">
            <IngredientEditor
              ingredients={dish.ingredients}
              isEditing={editingIngredientsDishId === dish.id}
              onToggleEdit={() => onToggleEditIngredients(dish.id)}
              onChange={(next) => onUpdateIngredients(dish.id, next)}
              lang={lang}
            />
          </div>

          {renderDietarySection()}
          {renderAllergensSection()}
          {renderSpiceSection()}
          {renderPairingSection(false)}
          {renderNutritionSection()}
        </div>

        <div className="pt-3 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            {dish.imageUrl ? (
              dish.driveFileUrl ? (
                <a
                  href={dish.driveFileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900"
                >
                  <Cloud size={13} />
                  {t.savedToDriveLabel}
                  <ExternalLink size={11} />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => onSaveToDrive(dish.id)}
                  disabled={dish.isSavingToDrive}
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-600 hover:text-zinc-900 disabled:opacity-50"
                >
                  {dish.isSavingToDrive ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <CloudUpload size={13} />
                  )}
                  {dish.isSavingToDrive ? t.savingToDriveLabel : t.saveToDriveBtn}
                </button>
              )
            ) : (
              <span className="text-[11px] text-zinc-400">{t.readyToShoot}</span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onOpenCompare(dish)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-600 hover:text-zinc-900 transition-colors"
            >
              <Columns2 size={12} />
              <span>
                {t.compareBtn}
                {styleShotCount > 1 ? ` (${styleShotCount})` : ''}
              </span>
            </button>

            {dish.imageUrl && (
              <button
                type="button"
                onClick={() => onGenerateImage(dish.id)}
                disabled={dish.isGenerating}
                className="text-[11px] font-medium text-zinc-400 hover:text-zinc-700 transition-colors"
              >
                {t.reshootBtn}
              </button>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
});

DishCardItem.displayName = 'DishCardItem';
