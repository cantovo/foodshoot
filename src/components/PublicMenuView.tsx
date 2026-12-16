/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  Loader2,
  Search,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion, MotionConfig } from 'motion/react';
import {
  AllergenBadge,
  BeveragePairingCard,
  ChiliPepperIcon,
  DietaryBadge,
  NutritionBadges,
  PublicDish,
  PublishedMenuData,
  SpiceLevelIndicator,
  sortMenuCategories,
} from './MenuBadges';
import { IngredientList } from './IngredientEditor';
import {
  getAllergenLabel,
  getCategoryLabel,
  getDietaryTagLabel,
  getInitialLanguage,
  Language,
  persistLanguage,
  TEXT,
} from '../i18n/translations';
import { LanguageToggle } from './LanguageToggle';

interface PublicMenuViewProps {
  menuId: string;
  onExitToStudio: () => void;
  lang?: Language;
  onLangChange?: (lang: Language) => void;
}

export const PublicMenuView: React.FC<PublicMenuViewProps> = ({
  menuId,
  onExitToStudio,
  lang: controlledLang,
  onLangChange,
}) => {
  const [internalLang, setInternalLang] = useState<Language>(() => getInitialLanguage());
  const lang = controlledLang ?? internalLang;
  const setLang = (next: Language) => {
    persistLanguage(next);
    setInternalLang(next);
    onLangChange?.(next);
  };

  const t = TEXT[lang];
  const pm = t.publicMenu;

  const [menu, setMenu] = useState<PublishedMenuData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedDietary, setSelectedDietary] = useState<string>('All');
  const [minSpiceFilter, setMinSpiceFilter] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDish, setSelectedDish] = useState<PublicDish | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loadMenu = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/menus/${encodeURIComponent(menuId)}`);
        if (!res.ok) {
          const payload = await res.json().catch(() => ({}));
          throw new Error(
            payload.error || (res.status === 404 ? pm.notFoundError : pm.loadError)
          );
        }
        const data = (await res.json()) as PublishedMenuData;
        if (!cancelled) {
          setMenu(data);
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || pm.loadError);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };
    void loadMenu();
    return () => {
      cancelled = true;
    };
  }, [menuId, pm.loadError, pm.notFoundError]);

  const dishes = menu?.dishes || [];

  const availableCategories = useMemo(() => {
    const unique = Array.from(
      new Set<string>(dishes.map((d) => d.category || 'Entrees'))
    );
    return sortMenuCategories(unique);
  }, [dishes]);

  const availableDietaryTags = useMemo(() => {
    return Array.from(
      new Set<string>(dishes.flatMap((d) => d.dietaryTags || []))
    );
  }, [dishes]);

  const hasSpicyDishes = useMemo(
    () => dishes.some((d) => (d.spiceLevel || 0) >= 1),
    [dishes]
  );

  const filteredDishes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dishes.filter((dish) => {
      const cat = dish.category || 'Entrees';
      const matchesCat = selectedCategory === 'All' || cat === selectedCategory;
      const matchesDietary =
        selectedDietary === 'All' ||
        (dish.dietaryTags || []).includes(selectedDietary);
      const matchesSpice =
        minSpiceFilter === null || (dish.spiceLevel || 0) >= minSpiceFilter;
      const matchesSearch =
        !q ||
        dish.name.toLowerCase().includes(q) ||
        dish.description.toLowerCase().includes(q) ||
        (dish.ingredients || []).some((ing) => ing.toLowerCase().includes(q)) ||
        (dish.dietaryTags || []).some(
          (tag) =>
            tag.toLowerCase().includes(q) ||
            getDietaryTagLabel(tag, lang).toLowerCase().includes(q)
        ) ||
        (dish.allergens || []).some(
          (allergen) =>
            allergen.toLowerCase().includes(q) ||
            getAllergenLabel(allergen, lang).toLowerCase().includes(q)
        );
      return matchesCat && matchesDietary && matchesSpice && matchesSearch;
    });
  }, [dishes, selectedCategory, selectedDietary, minSpiceFilter, searchQuery, lang]);

  const groupedSections = useMemo(() => {
    const groups = new Map<string, PublicDish[]>();
    for (const dish of filteredDishes) {
      const cat = dish.category || 'Entrees';
      if (!groups.has(cat)) groups.set(cat, []);
      groups.get(cat)!.push(dish);
    }
    return sortMenuCategories(Array.from(groups.keys())).map((category) => ({
      category,
      items: groups.get(category)!,
    }));
  }, [filteredDishes]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-zinc-50 flex flex-col items-center justify-center p-6 text-center">
        <Loader2 size={32} className="animate-spin text-zinc-900 mb-3" />
        <p className="text-sm font-medium text-zinc-600">{pm.loading}</p>
      </div>
    );
  }

  if (error || !menu) {
    return (
      <div className="min-h-screen bg-zinc-50 flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-sm w-full bg-white border border-zinc-200 rounded-3xl p-8 shadow-sm">
          <div className="flex justify-end mb-2">
            <LanguageToggle lang={lang} onChange={setLang} compact />
          </div>
          <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-4">
            <AlertCircle size={24} />
          </div>
          <h1 className="text-lg font-bold text-zinc-900 mb-2">{pm.unavailableTitle}</h1>
          <p className="text-sm text-zinc-500 mb-6">
            {error || pm.unavailableFallback}
          </p>
          <button
            type="button"
            onClick={onExitToStudio}
            className="w-full py-3 rounded-xl bg-zinc-900 text-white text-sm font-semibold hover:bg-zinc-800 transition-colors inline-flex items-center justify-center gap-2"
          >
            <ArrowLeft size={16} />
            {pm.openStudio}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 font-sans pb-16">
      {/* Mobile-first Sticky Restaurant Header */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-zinc-200">
        <div className="max-w-2xl mx-auto px-4 pt-4 pb-3 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-zinc-900 text-white flex items-center justify-center shrink-0 shadow-sm">
                <UtensilsCrossed size={18} />
              </div>
              <div className="min-w-0">
                <h1 className="text-lg font-bold tracking-tight text-zinc-900 truncate">
                  {menu.restaurantName}
                </h1>
                {menu.subtitle ? (
                  <p className="text-xs text-zinc-500 truncate">{menu.subtitle}</p>
                ) : (
                  <p className="text-xs text-zinc-500">
                    {pm.defaultSubtitle(dishes.length)}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <LanguageToggle lang={lang} onChange={setLang} compact />
              <button
                type="button"
                onClick={onExitToStudio}
                className="text-[11px] font-semibold text-zinc-500 hover:text-zinc-900 px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-zinc-50 shrink-0"
              >
                {pm.studioBtn}
              </button>
            </div>
          </div>

          {/* Search Bar */}
          <div className="relative">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={pm.searchPlaceholder}
              className="w-full pl-9 pr-8 py-2 text-sm bg-zinc-100/80 border border-zinc-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-zinc-900 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={pm.clearSearchAria}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Section Pills */}
          {availableCategories.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
              <button
                type="button"
                onClick={() => setSelectedCategory('All')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors ${
                  selectedCategory === 'All'
                    ? 'bg-zinc-900 text-white border-zinc-900'
                    : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400'
                }`}
              >
                {pm.allCount(dishes.length)}
              </button>
              {availableCategories.map((cat) => {
                const active = selectedCategory === cat;
                const count = dishes.filter(
                  (d) => (d.category || 'Entrees') === cat
                ).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(active ? 'All' : cat)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors ${
                      active
                        ? 'bg-zinc-900 text-white border-zinc-900'
                        : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400'
                    }`}
                  >
                    {getCategoryLabel(cat, lang)} ({count})
                  </button>
                );
              })}
            </div>
          )}

          {/* Dietary Filter Pills */}
          {availableDietaryTags.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mr-1 shrink-0">
                {pm.dietaryLabel}
              </span>
              <button
                type="button"
                onClick={() => setSelectedDietary('All')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap border transition-colors ${
                  selectedDietary === 'All'
                    ? 'bg-zinc-900 text-white border-zinc-900'
                    : 'bg-white text-zinc-600 border-zinc-200'
                }`}
              >
                {pm.allLabel}
              </button>
              {availableDietaryTags.map((tag) => {
                const active = selectedDietary === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSelectedDietary(active ? 'All' : tag)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap border transition-colors ${
                      active
                        ? 'bg-zinc-900 text-white border-zinc-900'
                        : 'bg-white text-zinc-600 border-zinc-200'
                    }`}
                  >
                    {getDietaryTagLabel(tag, lang)}
                  </button>
                );
              })}
            </div>
          )}
          {/* Spice Level Filter Slider */}
          {hasSpicyDishes && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 shrink-0">
                {pm.spiceFilterLabel}
              </span>
              <button
                type="button"
                onClick={() => setMinSpiceFilter(null)}
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-colors ${
                  minSpiceFilter === null
                    ? 'bg-zinc-900 text-white border-zinc-900'
                    : 'bg-white text-zinc-600 border-zinc-200'
                }`}
              >
                {pm.allLabel}
              </button>
              <div className="flex items-center gap-2 bg-zinc-50 border border-zinc-200 rounded-full px-3 py-1">
                <span className="inline-flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setMinSpiceFilter(n)}
                      aria-label={t.spiceLevelTooltip(n)}
                      className="focus:outline-none"
                    >
                      <ChiliPepperIcon
                        filled={minSpiceFilter !== null ? n <= minSpiceFilter : n === 1}
                        size={11}
                      />
                    </button>
                  ))}
                </span>
                <input
                  type="range"
                  min={1}
                  max={5}
                  step={1}
                  value={minSpiceFilter ?? 1}
                  onChange={(e) => setMinSpiceFilter(Number(e.target.value))}
                  aria-label={t.spiceFilterRangeAria}
                  className="w-24 accent-red-600 cursor-pointer h-1.5"
                />
                {minSpiceFilter !== null && (
                  <span className="text-[11px] font-bold text-red-700">
                    {t.spiceFilterExactValue(minSpiceFilter)}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Menu Body */}
      <main className="max-w-2xl mx-auto px-4 pt-6 space-y-8">
        <MotionConfig reducedMotion="user">
          <LayoutGroup id="public-menu-gallery">
            {groupedSections.length === 0 ? (
              <motion.div
                key="public-empty-state"
                layout
                initial={{ opacity: 0, scale: 0.97, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: -6 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="bg-white border border-zinc-200 rounded-2xl p-10 text-center"
              >
                <p className="text-sm text-zinc-500">{pm.noMatches}</p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('All');
                    setSelectedDietary('All');
                    setMinSpiceFilter(null);
                    setSearchQuery('');
                  }}
                  className="mt-3 text-xs font-semibold text-zinc-900 underline underline-offset-2"
                >
                  {pm.resetFilters}
                </button>
              </motion.div>
            ) : (
              <AnimatePresence mode="popLayout" initial={false}>
                {groupedSections.map((section) => (
                  <motion.section
                    key={section.category}
                    layout
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{
                      layout: { type: 'spring', stiffness: 350, damping: 30, mass: 0.85 },
                      opacity: { duration: 0.2 },
                      y: { duration: 0.22 },
                    }}
                    className="space-y-4"
                  >
                    <motion.div
                      layout="position"
                      className="flex items-center justify-between border-b border-zinc-200 pb-2"
                    >
                      <h2 className="text-xs font-bold uppercase tracking-widest text-zinc-900">
                        {getCategoryLabel(section.category, lang)}
                      </h2>
                      <span className="text-[11px] font-bold text-zinc-500 bg-zinc-200/70 px-2 py-0.5 rounded-full">
                        {section.items.length}
                      </span>
                    </motion.div>

                    <motion.div
                      layout
                      transition={{
                        layout: { type: 'spring', stiffness: 350, damping: 30, mass: 0.85 },
                      }}
                      className="space-y-4"
                    >
                      <AnimatePresence mode="popLayout" initial={false}>
                        {section.items.map((dish) => (
                          <motion.button
                            key={dish.id}
                            layout
                            initial={{ opacity: 0, scale: 0.96, y: 10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.94, y: -6 }}
                            transition={{
                              layout: { type: 'spring', stiffness: 350, damping: 30, mass: 0.85 },
                              opacity: { duration: 0.2 },
                              scale: { duration: 0.22, ease: [0.22, 1, 0.36, 1] },
                              y: { duration: 0.22, ease: [0.22, 1, 0.36, 1] },
                            }}
                            type="button"
                            onClick={() => setSelectedDish(dish)}
                            className="w-full text-left bg-white rounded-2xl border border-zinc-200 shadow-xs hover:shadow-md transition-[border-color,box-shadow,background-color] duration-200 overflow-hidden flex flex-col sm:flex-row will-change-transform"
                          >
                            {dish.imageUrl && (
                              <div className="w-full sm:w-40 aspect-4/3 sm:aspect-square bg-zinc-100 shrink-0 overflow-hidden">
                                <img
                                  src={dish.imageUrl}
                                  alt={dish.name}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            )}
                            <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                              <div>
                                <div className="flex items-start justify-between gap-3">
                                  <h3 className="font-bold text-base text-zinc-900 leading-snug">
                                    {dish.name}
                                  </h3>
                                  {dish.price && (
                                    <span className="bg-zinc-900 text-white text-xs font-bold px-2.5 py-1 rounded-full shrink-0">
                                      {dish.price}
                                    </span>
                                  )}
                                </div>
                                {dish.description && (
                                  <p className="text-xs text-zinc-600 mt-1.5 leading-relaxed">
                                    {dish.description}
                                  </p>
                                )}
                              </div>

                              <div className="space-y-2">
                                {dish.ingredients && dish.ingredients.length > 0 && (
                                  <IngredientList ingredients={dish.ingredients} lang={lang} compact />
                                )}
                                {dish.dietaryTags && dish.dietaryTags.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5">
                                    {dish.dietaryTags.map((tag) => (
                                      <DietaryBadge key={tag} tag={tag} lang={lang} />
                                    ))}
                                  </div>
                                )}
                                {dish.allergens && dish.allergens.length > 0 && (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 mr-0.5">
                                      {pm.allergensHeader}:
                                    </span>
                                    {dish.allergens.map((allergen) => (
                                      <AllergenBadge key={allergen} allergen={allergen} lang={lang} />
                                    ))}
                                  </div>
                                )}
                                {dish.spiceLevel && dish.spiceLevel >= 1 && (
                                  <div>
                                    <SpiceLevelIndicator spiceLevel={dish.spiceLevel} lang={lang} compact />
                                  </div>
                                )}
                                {dish.pairing && (
                                  <BeveragePairingCard pairing={dish.pairing} lang={lang} compact />
                                )}
                                {dish.nutrition && (
                                  <NutritionBadges nutrition={dish.nutrition} lang={lang} />
                                )}
                              </div>
                            </div>
                          </motion.button>
                        ))}
                      </AnimatePresence>
                    </motion.div>
                  </motion.section>
                ))}
              </AnimatePresence>
            )}
          </LayoutGroup>
        </MotionConfig>

        <footer className="pt-8 pb-4 text-center border-t border-zinc-200">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-400">
            <Camera size={13} />
            <span>{pm.poweredBy}</span>
          </div>
        </footer>
      </main>

      {/* Mobile Dish Detail Sheet */}
      <AnimatePresence>
        {selectedDish && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setSelectedDish(null)}
          >
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl max-h-[90vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              {selectedDish.imageUrl && (
                <div className="relative bg-zinc-900 aspect-square max-h-[50vh] w-full">
                  <img
                    src={selectedDish.imageUrl}
                    alt={selectedDish.name}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setSelectedDish(null)}
                    aria-label={pm.closeDishAria}
                    className="absolute top-3 right-3 p-2 rounded-full bg-black/60 text-white hover:bg-black/80"
                  >
                    <X size={18} />
                  </button>
                </div>
              )}

              <div className="p-6 space-y-4 overflow-y-auto">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    {selectedDish.category && (
                      <span className="inline-block text-[10px] font-bold uppercase tracking-widest text-zinc-500 bg-zinc-100 border border-zinc-200 px-2.5 py-0.5 rounded-full mb-2">
                        {getCategoryLabel(selectedDish.category, lang)}
                      </span>
                    )}
                    <h3 className="text-xl font-bold text-zinc-900">
                      {selectedDish.name}
                    </h3>
                  </div>
                  {selectedDish.price && (
                    <span className="bg-zinc-900 text-white text-sm font-bold px-3.5 py-1 rounded-full shrink-0">
                      {selectedDish.price}
                    </span>
                  )}
                </div>

                {selectedDish.description && (
                  <p className="text-sm text-zinc-600 leading-relaxed">
                    {selectedDish.description}
                  </p>
                )}

                {selectedDish.ingredients && selectedDish.ingredients.length > 0 && (
                  <div className="pt-3 border-t border-zinc-100">
                    <IngredientList ingredients={selectedDish.ingredients} lang={lang} />
                  </div>
                )}

                {selectedDish.dietaryTags && selectedDish.dietaryTags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedDish.dietaryTags.map((tag) => (
                      <DietaryBadge key={tag} tag={tag} lang={lang} />
                    ))}
                  </div>
                )}

                {selectedDish.allergens && selectedDish.allergens.length > 0 && (
                  <div className="pt-3 border-t border-zinc-100 space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                      {pm.allergensHeader}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedDish.allergens.map((allergen) => (
                        <AllergenBadge key={allergen} allergen={allergen} lang={lang} />
                      ))}
                    </div>
                  </div>
                )}

                {selectedDish.spiceLevel && selectedDish.spiceLevel >= 1 && (
                  <div className="pt-3 border-t border-zinc-100 space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-red-700">
                      {pm.spiceHeader}
                    </p>
                    <SpiceLevelIndicator spiceLevel={selectedDish.spiceLevel} lang={lang} />
                  </div>
                )}

                {selectedDish.pairing && (
                  <div className="pt-3 border-t border-zinc-100 space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-rose-800">
                      {pm.pairingHeader}
                    </p>
                    <BeveragePairingCard pairing={selectedDish.pairing} lang={lang} />
                  </div>
                )}

                {selectedDish.nutrition && (
                  <div className="pt-3 border-t border-zinc-100 space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      {pm.estNutritionHeader}
                    </p>
                    <NutritionBadges nutrition={selectedDish.nutrition} lang={lang} />
                  </div>
                )}

                {!selectedDish.imageUrl && (
                  <button
                    type="button"
                    onClick={() => setSelectedDish(null)}
                    className="w-full py-2.5 rounded-xl bg-zinc-100 text-zinc-800 text-sm font-semibold"
                  >
                    {pm.closeBtn}
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
