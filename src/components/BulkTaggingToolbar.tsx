/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Check,
  CheckSquare,
  Minus,
  Plus,
  ShieldAlert,
  Tags,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  getAllergenLabel,
  getDietaryTagLabel,
  Language,
  TEXT,
} from '../i18n/translations';

export type BulkTagActionMode = 'add' | 'remove';

interface BulkTaggingToolbarProps {
  lang?: Language;
  selectedCount: number;
  visibleCount: number;
  allVisibleSelected: boolean;
  dietaryOptions: readonly string[];
  allergenOptions: readonly string[];
  onSelectAllVisible: () => void;
  onClearSelection: () => void;
  onClose: () => void;
  onApply: (payload: {
    mode: BulkTagActionMode;
    dietaryTags: string[];
    allergens: string[];
  }) => void;
}

export const BulkTaggingToolbar: React.FC<BulkTaggingToolbarProps> = ({
  lang = 'en' as Language,
  selectedCount,
  visibleCount,
  allVisibleSelected,
  dietaryOptions,
  allergenOptions,
  onSelectAllVisible,
  onClearSelection,
  onClose,
  onApply,
}) => {
  const t = TEXT[lang];
  const bt = t.bulkTagging;

  const [mode, setMode] = useState<BulkTagActionMode>('add');
  const [queuedDietary, setQueuedDietary] = useState<string[]>([]);
  const [queuedAllergens, setQueuedAllergens] = useState<string[]>([]);

  const toggleDietary = (tag: string) => {
    setQueuedDietary((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  const toggleAllergen = (allergen: string) => {
    setQueuedAllergens((prev) =>
      prev.includes(allergen)
        ? prev.filter((item) => item !== allergen)
        : [...prev, allergen]
    );
  };

  const totalQueued = queuedDietary.length + queuedAllergens.length;
  const canApply = selectedCount > 0 && totalQueued > 0;

  const handleApplyClick = () => {
    if (!canApply) return;
    onApply({
      mode,
      dietaryTags: queuedDietary,
      allergens: queuedAllergens,
    });
    setQueuedDietary([]);
    setQueuedAllergens([]);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.18 }}
      className="mb-6 rounded-2xl border border-zinc-900/15 bg-white shadow-md shadow-zinc-200/60 overflow-hidden"
    >
      {/* Top Bar: Selection Status, Quick Select, Mode Switch & Close */}
      <div className="px-4 py-3 bg-zinc-900 text-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <CheckSquare size={16} className="text-emerald-400 shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider">
              {bt.title}
            </span>
          </div>

          <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-white/15 text-white">
            {selectedCount > 0 ? bt.selectedCount(selectedCount) : bt.selectPrompt}
          </span>

          {visibleCount > 0 && !allVisibleSelected && (
            <button
              type="button"
              onClick={onSelectAllVisible}
              className="text-[11px] font-semibold text-zinc-200 hover:text-white underline underline-offset-2 transition-colors"
            >
              {bt.selectAllVisible(visibleCount)}
            </button>
          )}

          {selectedCount > 0 && (
            <button
              type="button"
              onClick={onClearSelection}
              className="text-[11px] font-semibold text-zinc-300 hover:text-white underline underline-offset-2 transition-colors"
            >
              {bt.clearSelection}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label={bt.title}
            className="inline-flex items-center bg-white/10 p-0.5 rounded-full border border-white/15"
          >
            <button
              type="button"
              onClick={() => setMode('add')}
              aria-pressed={mode === 'add'}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all ${
                mode === 'add'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-200 hover:text-white'
              }`}
            >
              <Plus size={11} />
              <span>{bt.modeAdd}</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('remove')}
              aria-pressed={mode === 'remove'}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all ${
                mode === 'remove'
                  ? 'bg-red-500 text-white shadow-xs'
                  : 'text-zinc-200 hover:text-white'
              }`}
            >
              <Minus size={11} />
              <span>{bt.modeRemove}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={bt.closeAria}
            className="p-1.5 rounded-full text-zinc-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* Tag & Allergen Pickers + Apply Action */}
      <div className="p-4 space-y-3 bg-zinc-50/60">
        {/* Dietary Tags Row */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-zinc-500 min-w-[96px]">
            <Tags size={12} className="text-emerald-600" />
            <span>{bt.dietaryGroupLabel}</span>
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {dietaryOptions.map((tag) => {
              const active = queuedDietary.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleDietary(tag)}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border transition-all ${
                    active
                      ? mode === 'remove'
                        ? 'bg-red-600 text-white border-red-600 shadow-2xs'
                        : 'bg-emerald-700 text-white border-emerald-700 shadow-2xs'
                      : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-400'
                  }`}
                >
                  {active ? <Check size={11} /> : mode === 'remove' ? <Minus size={10} /> : <Plus size={10} />}
                  <span>{getDietaryTagLabel(tag, lang)}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Allergens Row */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-zinc-500 min-w-[96px]">
            <ShieldAlert size={12} className="text-amber-600" />
            <span>{bt.allergensGroupLabel}</span>
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {allergenOptions.map((allergen) => {
              const active = queuedAllergens.includes(allergen);
              return (
                <button
                  key={allergen}
                  type="button"
                  onClick={() => toggleAllergen(allergen)}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border transition-all ${
                    active
                      ? mode === 'remove'
                        ? 'bg-red-600 text-white border-red-600 shadow-2xs'
                        : 'bg-amber-600 text-white border-amber-600 shadow-2xs'
                      : 'bg-white text-amber-900 border-amber-200/90 hover:border-amber-400'
                  }`}
                >
                  {active ? <Check size={11} /> : mode === 'remove' ? <Minus size={10} /> : <Plus size={10} />}
                  <span>{getAllergenLabel(allergen, lang)}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer Action Row */}
        <div className="pt-2 border-t border-zinc-200/80 flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] text-zinc-500">
            {totalQueued === 0
              ? bt.pickTagsHint
              : selectedCount === 0
                ? bt.selectPrompt
                : mode === 'add'
                  ? bt.applyAddBtn(totalQueued, selectedCount)
                  : bt.applyRemoveBtn(totalQueued, selectedCount)}
          </span>

          <button
            type="button"
            onClick={handleApplyClick}
            disabled={!canApply}
            className={`px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-all shadow-xs disabled:opacity-40 disabled:cursor-not-allowed ${
              mode === 'remove'
                ? 'bg-red-600 hover:bg-red-700 text-white'
                : 'bg-zinc-900 hover:bg-zinc-800 text-white'
            }`}
          >
            {mode === 'remove' ? <Minus size={13} /> : <Check size={13} />}
            <span>
              {canApply
                ? mode === 'add'
                  ? bt.applyAddBtn(totalQueued, selectedCount)
                  : bt.applyRemoveBtn(totalQueued, selectedCount)
                : mode === 'add'
                  ? bt.modeAdd
                  : bt.modeRemove}
            </span>
          </button>
        </div>
      </div>
    </motion.div>
  );
};
