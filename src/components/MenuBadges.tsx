/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  AlertTriangle,
  Bean,
  Egg,
  Flame,
  GlassWater,
  Leaf,
  Milk,
  MilkOff,
  Nut,
  RefreshCw,
  Shell,
  Sprout,
  Tag,
  WheatOff,
  Wine,
  X,
} from 'lucide-react';
import { BeveragePairing, NutritionEstimate } from '../services/googleSheets';
import {
  getAllergenLabel,
  getDietaryTagLabel,
  Language,
  TEXT,
} from '../i18n/translations';

export interface PublicDish {
  id: string;
  name: string;
  description: string;
  price?: string;
  category?: string;
  dietaryTags?: string[];
  allergens?: string[];
  spiceLevel?: number;
  pairing?: BeveragePairing;
  ingredients?: string[];
  nutrition?: NutritionEstimate;
  imageUrl?: string;
}

export interface PublishedMenuData {
  id: string;
  restaurantName: string;
  subtitle?: string;
  style?: string;
  dishes: PublicDish[];
  createdAt?: string;
  updatedAt?: string;
}

export const CATEGORY_SORT_ORDER: Record<string, number> = {
  Appetizers: 1,
  Salads: 2,
  Soups: 3,
  Entrees: 4,
  Sides: 5,
  Desserts: 6,
  Beverages: 7,
};

export function sortMenuCategories(categories: string[]): string[] {
  return [...categories].sort((a, b) => {
    const orderA = CATEGORY_SORT_ORDER[a] ?? 50;
    const orderB = CATEGORY_SORT_ORDER[b] ?? 50;
    if (orderA !== orderB) return orderA - orderB;
    return a.localeCompare(b);
  });
}

export function getDietaryBadgeConfig(tag: string): {
  classes: string;
  Icon: React.ComponentType<{ size?: number; className?: string }>;
} {
  const lower = tag.toLowerCase();
  if (lower === 'vegan') {
    return {
      classes: 'bg-teal-50 text-teal-800 border-teal-200',
      Icon: Sprout,
    };
  }
  if (lower === 'vegetarian') {
    return {
      classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      Icon: Leaf,
    };
  }
  if (lower === 'gluten-free') {
    return {
      classes: 'bg-amber-50 text-amber-800 border-amber-200',
      Icon: WheatOff,
    };
  }
  if (lower === 'spicy') {
    return {
      classes: 'bg-rose-50 text-rose-700 border-rose-200',
      Icon: Flame,
    };
  }
  if (lower === 'dairy-free') {
    return {
      classes: 'bg-sky-50 text-sky-800 border-sky-200',
      Icon: MilkOff,
    };
  }
  return {
    classes: 'bg-zinc-100 text-zinc-700 border-zinc-200',
    Icon: Tag,
  };
}

export const DietaryBadge: React.FC<{
  tag: string;
  lang?: Language;
  onRemove?: () => void;
}> = ({ tag, lang = 'en' as Language, onRemove }) => {
  const { classes, Icon } = getDietaryBadgeConfig(tag);
  const label = getDietaryTagLabel(tag, lang);
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${classes}`}
    >
      <Icon size={11} className="shrink-0" />
      <span>{label}</span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={lang === 'zh' ? `移除 ${label}` : `Remove ${label} tag`}
          className="ml-0.5 hover:opacity-70"
        >
          <X size={10} />
        </button>
      )}
    </span>
  );
};

export const NutritionBadges: React.FC<{
  nutrition: NutritionEstimate;
  lang?: Language;
}> = ({ nutrition, lang = 'en' as Language }) => {
  const t = TEXT[lang];
  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      title={t.nutritionTooltip}
    >
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-orange-50 text-orange-800 border border-orange-200/80">
        {t.nutritionKcal(nutrition.calories)}
      </span>
      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200/80">
        {t.nutritionProtein(nutrition.proteinG)}
      </span>
      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-sky-50 text-sky-800 border border-sky-200/80">
        {t.nutritionCarbs(nutrition.carbsG)}
      </span>
      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200/80">
        {t.nutritionFats(nutrition.fatG)}
      </span>
    </div>
  );
};

export function getAllergenBadgeConfig(allergen: string): {
  classes: string;
  Icon: React.ComponentType<{ size?: number; className?: string }>;
} {
  const lower = allergen.toLowerCase();
  if (lower === 'nuts') {
    return {
      classes: 'bg-amber-50 text-amber-900 border-amber-300/90',
      Icon: Nut,
    };
  }
  if (lower === 'dairy') {
    return {
      classes: 'bg-blue-50 text-blue-900 border-blue-200',
      Icon: Milk,
    };
  }
  if (lower === 'soy') {
    return {
      classes: 'bg-yellow-50 text-yellow-900 border-yellow-300/90',
      Icon: Bean,
    };
  }
  if (lower === 'shellfish') {
    return {
      classes: 'bg-rose-50 text-rose-900 border-rose-200',
      Icon: Shell,
    };
  }
  if (lower === 'eggs') {
    return {
      classes: 'bg-orange-50 text-orange-900 border-orange-200',
      Icon: Egg,
    };
  }
  return {
    classes: 'bg-red-50 text-red-800 border-red-200',
    Icon: AlertTriangle,
  };
}

export const AllergenBadge: React.FC<{
  allergen: string;
  lang?: Language;
  onRemove?: () => void;
}> = ({ allergen, lang = 'en' as Language, onRemove }) => {
  const { classes, Icon } = getAllergenBadgeConfig(allergen);
  const label = getAllergenLabel(allergen, lang);
  const t = TEXT[lang];
  return (
    <span
      title={t.allergenTooltip(label)}
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${classes}`}
    >
      <Icon size={11} className="shrink-0" />
      <span>{label}</span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={lang === 'zh' ? `移除过敏原 ${label}` : `Remove ${label} allergen`}
          className="ml-0.5 hover:opacity-70"
        >
          <X size={10} />
        </button>
      )}
    </span>
  );
};

export const ChiliPepperIcon: React.FC<{
  filled?: boolean;
  size?: number;
  className?: string;
}> = ({ filled = true, size = 13, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    <path
      d="M15.5 3.5c1 .4 1.8 1.2 2.2 2.2"
      stroke={filled ? '#15803d' : '#a1a1aa'}
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path
      d="M17.2 6.2c-2-.9-4.5-.2-5.7 1.6-.9 1.3-1.4 3.1-2.5 4.9-1.2 2-3 3.7-5 4.8-.5.3-.5 1 0 1.2 2.6 1.2 5.9.9 8.7-.9 3.1-2 5.4-5.4 5.9-8.8.2-1.3-.3-2.3-1.4-2.8Z"
      fill={filled ? '#dc2626' : 'transparent'}
      stroke={filled ? '#b91c1c' : '#d4d4d8'}
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
  </svg>
);

export const SpiceLevelIndicator: React.FC<{
  spiceLevel?: number;
  lang?: Language;
  onChange?: (level: number) => void;
  compact?: boolean;
}> = ({ spiceLevel = 0, lang = 'en' as Language, onChange, compact = false }) => {
  const t = TEXT[lang];
  const level = Math.min(5, Math.max(0, Math.round(spiceLevel || 0)));
  if (!onChange && level === 0) return null;

  const levelName = t.spiceLevelNames[level] || t.spiceLevelNames[0];

  if (!onChange) {
    return (
      <span
        title={t.spiceLevelTooltip(level)}
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 border border-red-200/80 text-red-800 text-[11px] font-semibold"
      >
        <span className="inline-flex items-center gap-0.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <ChiliPepperIcon
              key={n}
              filled={n <= level}
              size={compact ? 11 : 12}
            />
          ))}
        </span>
        <span className="text-[10px] font-bold">{levelName}</span>
      </span>
    );
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
        {t.spiceLevelLabel}
      </span>
      <div
        role="group"
        aria-label={t.spiceLevelTooltip(level)}
        className="inline-flex items-center gap-0.5 bg-zinc-50 border border-zinc-200 rounded-full px-2 py-0.5"
      >
        {[1, 2, 3, 4, 5].map((n) => {
          const active = n <= level;
          return (
            <button
              key={n}
              type="button"
              onClick={() => onChange(level === n ? 0 : n)}
              title={t.spiceLevelTooltip(n)}
              aria-label={t.spiceLevelTooltip(n)}
              aria-pressed={active}
              className="p-0.5 rounded-full hover:scale-115 transition-transform focus:outline-none"
            >
              <ChiliPepperIcon filled={active} size={13} />
            </button>
          );
        })}
        <span className="ml-1 text-[10px] font-semibold text-zinc-600 pr-0.5">
          {level > 0 ? levelName : t.spiceLevelNone}
        </span>
        {level > 0 && (
          <button
            type="button"
            onClick={() => onChange(0)}
            title={t.clearSpiceTitle}
            aria-label={t.clearSpiceTitle}
            className="text-zinc-400 hover:text-zinc-700 p-0.5 rounded-full"
          >
            <X size={10} />
          </button>
        )}
      </div>
    </div>
  );
};

export const BeveragePairingCard: React.FC<{
  pairing: BeveragePairing;
  lang?: Language;
  compact?: boolean;
  onRefresh?: () => void;
}> = ({ pairing, lang = 'en' as Language, compact = false, onRefresh }) => {
  const t = TEXT[lang];
  if (!pairing.wine && !pairing.nonAlcoholic) return null;

  return (
    <div
      className={`rounded-xl bg-rose-50/55 border border-rose-200/70 ${
        compact ? 'px-2.5 py-2' : 'px-3 py-2.5'
      } space-y-1`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-rose-900">
          <Wine size={11} className="shrink-0 text-rose-700" />
          <span>{t.pairingLabel}</span>
        </span>
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            title={t.refreshPairingTitle}
            aria-label={t.refreshPairingTitle}
            className="p-0.5 text-rose-700/70 hover:text-rose-950 rounded transition-colors"
          >
            <RefreshCw size={11} />
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
        {pairing.wine && (
          <span className="inline-flex items-center gap-1 font-semibold text-rose-950">
            <Wine size={11} className="shrink-0 text-rose-700" />
            <span className="text-rose-700/80 font-medium">{t.winePairingLabel}:</span>
            <span>{pairing.wine}</span>
          </span>
        )}
        {pairing.nonAlcoholic && (
          <span className="inline-flex items-center gap-1 font-medium text-zinc-700">
            <GlassWater size={11} className="shrink-0 text-sky-700" />
            <span className="text-zinc-500">{t.nonAlcoholicPairingLabel}:</span>
            <span>{pairing.nonAlcoholic}</span>
          </span>
        )}
      </div>

      {pairing.rationale && !compact && (
        <p className="text-[11px] text-zinc-600 leading-snug italic">{pairing.rationale}</p>
      )}
    </div>
  );
};
