/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Languages } from 'lucide-react';
import { Language } from '../i18n/translations';

export const LanguageToggle: React.FC<{
  lang: Language;
  onChange: (lang: Language) => void;
  compact?: boolean;
}> = ({ lang, onChange, compact = false }) => (
  <div
    className="inline-flex items-center bg-zinc-100 border border-zinc-200 rounded-full p-0.5 shrink-0"
    role="group"
    aria-label={lang === 'zh' ? '切换语言' : 'Switch language'}
  >
    {!compact && <Languages size={13} className="text-zinc-500 ml-2 mr-1 hidden sm:block" />}
    <button
      type="button"
      onClick={() => onChange('en')}
      className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${
        lang === 'en'
          ? 'bg-zinc-900 text-white shadow-xs'
          : 'text-zinc-600 hover:text-zinc-900'
      }`}
    >
      EN
    </button>
    <button
      type="button"
      onClick={() => onChange('zh')}
      className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${
        lang === 'zh'
          ? 'bg-zinc-900 text-white shadow-xs'
          : 'text-zinc-600 hover:text-zinc-900'
      }`}
    >
      中文
    </button>
  </div>
);
