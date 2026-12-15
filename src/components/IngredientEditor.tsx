/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Check, Pencil, Plus, Utensils, X } from 'lucide-react';
import { Language, TEXT } from '../i18n/translations';

export function sanitizeIngredientList(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of items) {
    const cleaned = String(raw ?? '').trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(cleaned);
    }
  }
  return result;
}

export function parseIngredientInput(raw: string): string[] {
  return sanitizeIngredientList(raw.split(/[,，、;；\n]+/));
}

interface IngredientListProps {
  ingredients?: string[];
  lang?: Language;
  compact?: boolean;
}

export const IngredientList: React.FC<IngredientListProps> = ({
  ingredients = [],
  lang = 'en' as Language,
  compact = false,
}) => {
  if (ingredients.length === 0) return null;
  const t = TEXT[lang];

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
        <Utensils size={10} className="shrink-0" />
        <span>{t.ingredientsLabel}</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {ingredients.map((item) => (
          <span
            key={item}
            className={`inline-flex items-center rounded-md border border-stone-200 bg-stone-100/90 text-stone-700 font-medium ${
              compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
            }`}
          >
            {item}
          </span>
        ))}
      </div>
    </div>
  );
};

interface IngredientEditorProps {
  ingredients?: string[];
  isEditing: boolean;
  onToggleEdit: () => void;
  onChange: (nextIngredients: string[]) => void;
  lang?: Language;
}

export const IngredientEditor: React.FC<IngredientEditorProps> = ({
  ingredients = [],
  isEditing,
  onToggleEdit,
  onChange,
  lang = 'en' as Language,
}) => {
  const t = TEXT[lang];
  const [draft, setDraft] = useState('');

  const mergePendingDraft = (currentList: string[], text: string): string[] => {
    const incoming = parseIngredientInput(text);
    if (incoming.length === 0) return currentList;
    return sanitizeIngredientList([...currentList, ...incoming]);
  };

  const handleAdd = () => {
    const next = mergePendingDraft(ingredients, draft);
    if (next.length !== ingredients.length) {
      onChange(next);
    }
    setDraft('');
  };

  const handleRemove = (target: string) => {
    const targetLower = target.toLowerCase();
    onChange(ingredients.filter((item) => item.toLowerCase() !== targetLower));
  };

  const handleDone = () => {
    if (draft.trim()) {
      const next = mergePendingDraft(ingredients, draft);
      onChange(next);
      setDraft('');
    }
    onToggleEdit();
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
          <Utensils size={10} className="shrink-0" />
          <span>{t.ingredientsLabel}</span>
          {ingredients.length > 0 && (
            <span className="text-[10px] font-semibold text-zinc-400">
              ({ingredients.length})
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={isEditing ? handleDone : onToggleEdit}
          title={t.editIngredientsTitle}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold text-zinc-500 hover:text-zinc-900 border border-dashed border-zinc-200 hover:border-zinc-400 transition-colors"
        >
          {isEditing ? (
            <>
              <Check size={10} />
              {t.doneBtn}
            </>
          ) : (
            <>
              <Pencil size={9} />
              {ingredients.length > 0 ? t.editIngredientsBtn : t.addIngredientsBtn}
            </>
          )}
        </button>
      </div>

      {ingredients.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {ingredients.map((item) => (
            <span
              key={item}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-stone-100 text-stone-700 border border-stone-200"
            >
              <span>{item}</span>
              {isEditing && (
                <button
                  type="button"
                  onClick={() => handleRemove(item)}
                  aria-label={t.removeIngredientAria(item)}
                  className="text-stone-400 hover:text-red-600 transition-colors ml-0.5"
                >
                  <X size={10} />
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      {isEditing && (
        <div className="p-2.5 bg-zinc-50 border border-zinc-200 rounded-xl space-y-1.5">
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAdd();
                } else if (e.key === 'Escape') {
                  setDraft('');
                  onToggleEdit();
                }
              }}
              placeholder={t.ingredientPlaceholder}
              autoFocus
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-zinc-200 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-900"
            />
            <button
              type="button"
              onClick={handleAdd}
              disabled={!draft.trim()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 disabled:opacity-40 shrink-0 transition-colors"
            >
              <Plus size={12} />
              {t.addIngredientAction}
            </button>
          </div>
          <p className="text-[10px] text-zinc-400">{t.ingredientsHint}</p>
        </div>
      )}
    </div>
  );
};
