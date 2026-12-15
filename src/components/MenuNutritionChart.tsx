/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, ChevronDown, ChevronUp, Flame, Loader2, Sparkles } from 'lucide-react';
import { NutritionEstimate } from '../services/googleSheets';
import { Language, TEXT } from '../i18n/translations';

export interface ChartDishItem {
  id: string;
  name: string;
  nutrition?: NutritionEstimate;
  isEstimatingNutrition?: boolean;
}

interface MenuNutritionChartProps {
  dishes: ChartDishItem[];
  lang?: Language;
  onEstimateMissing?: (missingDishes: ChartDishItem[]) => void;
}

const MACRO_COLORS = {
  protein: '#6366f1', // Indigo 500
  carbs: '#0ea5e9', // Sky 500
  fats: '#f59e0b', // Amber 500
} as const;

export const MenuNutritionChart: React.FC<MenuNutritionChartProps> = ({
  dishes,
  lang = 'en' as Language,
  onEstimateMissing,
}) => {
  const t = TEXT[lang];
  const nc = t.nutritionChart;
  const [isExpanded, setIsExpanded] = useState(true);

  const summary = useMemo(() => {
    const analyzedDishes = dishes.filter((d) => Boolean(d.nutrition));
    const missingDishes = dishes.filter((d) => !d.nutrition);
    const isEstimatingAny = dishes.some((d) => Boolean(d.isEstimatingNutrition));

    let totalCalories = 0;
    let totalProteinG = 0;
    let totalCarbsG = 0;
    let totalFatG = 0;

    for (const d of analyzedDishes) {
      if (!d.nutrition) continue;
      totalCalories += d.nutrition.calories;
      totalProteinG += d.nutrition.proteinG;
      totalCarbsG += d.nutrition.carbsG;
      totalFatG += d.nutrition.fatG;
    }

    const totalMacroG = totalProteinG + totalCarbsG + totalFatG;
    const avgCalories =
      analyzedDishes.length > 0 ? Math.round(totalCalories / analyzedDishes.length) : 0;

    const macroData = [
      {
        key: 'protein',
        name: nc.proteinLabel,
        value: totalProteinG,
        percent: totalMacroG > 0 ? Math.round((totalProteinG / totalMacroG) * 100) : 0,
        color: MACRO_COLORS.protein,
      },
      {
        key: 'carbs',
        name: nc.carbsLabel,
        value: totalCarbsG,
        percent: totalMacroG > 0 ? Math.round((totalCarbsG / totalMacroG) * 100) : 0,
        color: MACRO_COLORS.carbs,
      },
      {
        key: 'fats',
        name: nc.fatsLabel,
        value: totalFatG,
        percent: totalMacroG > 0 ? Math.round((totalFatG / totalMacroG) * 100) : 0,
        color: MACRO_COLORS.fats,
      },
    ];

    const dishBarData = analyzedDishes.map((d) => {
      const trimmed = d.name.trim();
      const shortName = trimmed.length > 14 ? `${trimmed.slice(0, 13)}…` : trimmed;
      return {
        id: d.id,
        fullName: trimmed,
        shortName,
        calories: d.nutrition?.calories || 0,
        proteinG: d.nutrition?.proteinG || 0,
        carbsG: d.nutrition?.carbsG || 0,
        fatG: d.nutrition?.fatG || 0,
      };
    });

    return {
      analyzedCount: analyzedDishes.length,
      missingDishes,
      isEstimatingAny,
      totalCalories,
      avgCalories,
      totalProteinG,
      totalCarbsG,
      totalFatG,
      totalMacroG,
      macroData,
      dishBarData,
    };
  }, [dishes, nc.carbsLabel, nc.fatsLabel, nc.proteinLabel]);

  if (dishes.length === 0) return null;

  return (
    <section className="mb-8 bg-white rounded-2xl border border-zinc-200 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 bg-zinc-50/50">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-zinc-900 text-white flex items-center justify-center shrink-0">
            <BarChart3 size={16} />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-zinc-900 truncate">{nc.title}</h3>
            <p className="text-[11px] text-zinc-500">
              {nc.subtitle(summary.analyzedCount, dishes.length)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {summary.missingDishes.length > 0 && onEstimateMissing && (
            <button
              type="button"
              onClick={() => onEstimateMissing(summary.missingDishes)}
              disabled={summary.isEstimatingAny}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold bg-zinc-900 text-white hover:bg-zinc-800 disabled:opacity-50 transition-colors"
            >
              {summary.isEstimatingAny ? (
                <Loader2 size={12} className="animate-spin" />
              ) : (
                <Sparkles size={12} />
              )}
              {summary.analyzedCount === 0
                ? nc.estimateAllBtn
                : nc.estimateMissingBtn(summary.missingDishes.length)}
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-label={isExpanded ? nc.collapseLabel : nc.expandLabel}
            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors"
          >
            {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="p-5 space-y-5">
          {summary.analyzedCount === 0 ? (
            <div className="py-8 text-center flex flex-col items-center justify-center gap-2.5">
              {summary.isEstimatingAny ? (
                <>
                  <Loader2 size={22} className="animate-spin text-zinc-700" />
                  <p className="text-xs font-medium text-zinc-500">{nc.estimatingLabel}</p>
                </>
              ) : (
                <p className="text-xs text-zinc-500">{nc.emptyHint}</p>
              )}
            </div>
          ) : (
            <>
              {/* KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl bg-orange-50/80 border border-orange-200/80 px-3.5 py-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-orange-800">
                    <Flame size={13} className="shrink-0" />
                    <span className="truncate">{nc.totalCaloriesLabel}</span>
                  </div>
                  <p className="text-lg font-bold text-orange-950 mt-1 tabular-nums">
                    {summary.totalCalories.toLocaleString()}{' '}
                    <span className="text-xs font-semibold">{nc.caloriesUnit}</span>
                  </p>
                  <p className="text-[10px] text-orange-700/90 mt-0.5">
                    {nc.avgPerDish(summary.avgCalories)}
                  </p>
                </div>

                {summary.macroData.map((macro) => {
                  const styleMap: Record<string, { bg: string; text: string; sub: string }> = {
                    protein: {
                      bg: 'bg-indigo-50/80 border-indigo-200/80',
                      text: 'text-indigo-950',
                      sub: 'text-indigo-700',
                    },
                    carbs: {
                      bg: 'bg-sky-50/80 border-sky-200/80',
                      text: 'text-sky-950',
                      sub: 'text-sky-700',
                    },
                    fats: {
                      bg: 'bg-amber-50/80 border-amber-200/80',
                      text: 'text-amber-950',
                      sub: 'text-amber-700',
                    },
                  };
                  const st = styleMap[macro.key];
                  return (
                    <div key={macro.key} className={`rounded-xl border px-3.5 py-2.5 ${st.bg}`}>
                      <div className={`flex items-center gap-1.5 text-[11px] font-semibold ${st.sub}`}>
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: macro.color }}
                        />
                        <span className="truncate">{macro.name}</span>
                      </div>
                      <p className={`text-lg font-bold mt-1 tabular-nums ${st.text}`}>
                        {macro.value.toLocaleString()}
                        <span className="text-xs font-semibold ml-0.5">{nc.gramsUnit}</span>
                      </p>
                      <p className={`text-[10px] mt-0.5 font-semibold ${st.sub}`}>
                        {macro.percent}%
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Charts Grid */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 pt-1">
                {/* Bar Chart: Calories across all dishes */}
                <div className="xl:col-span-7 bg-zinc-50/70 border border-zinc-200/80 rounded-xl p-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-3">
                    {nc.caloriesByDishTitle}
                  </h4>
                  <div className="h-56 w-full min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={summary.dishBarData}
                        margin={{ top: 8, right: 8, left: -12, bottom: 16 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
                        <XAxis
                          dataKey="shortName"
                          tick={{ fontSize: 11, fill: '#71717a' }}
                          axisLine={{ stroke: '#e4e4e7' }}
                          tickLine={false}
                          interval={0}
                          angle={summary.dishBarData.length > 5 ? -20 : 0}
                          textAnchor={summary.dishBarData.length > 5 ? 'end' : 'middle'}
                          height={summary.dishBarData.length > 5 ? 46 : 28}
                        />
                        <YAxis
                          tick={{ fontSize: 11, fill: '#71717a' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          cursor={{ fill: 'rgba(24, 24, 27, 0.05)' }}
                          content={({ active, payload }) => {
                            if (!active || !payload || payload.length === 0) return null;
                            const item = payload[0].payload as (typeof summary.dishBarData)[number];
                            return (
                              <div className="bg-white border border-zinc-200 rounded-xl shadow-lg px-3 py-2 text-xs space-y-1">
                                <p className="font-bold text-zinc-900">{item.fullName}</p>
                                <p className="font-semibold text-orange-700">
                                  {t.nutritionKcal(item.calories)}
                                </p>
                                <p className="text-[11px] text-zinc-500">
                                  {t.nutritionProtein(item.proteinG)} • {t.nutritionCarbs(item.carbsG)} • {t.nutritionFats(item.fatG)}
                                </p>
                              </div>
                            );
                          }}
                        />
                        <Bar
                          dataKey="calories"
                          fill="#f97316"
                          radius={[6, 6, 0, 0]}
                          maxBarSize={42}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Donut Chart: Macronutrient Distribution */}
                <div className="xl:col-span-5 bg-zinc-50/70 border border-zinc-200/80 rounded-xl p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                      {nc.macroDistributionTitle}
                    </h4>
                    <span className="text-[10px] font-medium text-zinc-400">
                      {nc.macroWeightBasis}
                    </span>
                  </div>

                  <div className="relative h-44 w-full min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={summary.macroData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={48}
                          outerRadius={72}
                          paddingAngle={3}
                          strokeWidth={0}
                        >
                          {summary.macroData.map((entry) => (
                            <Cell key={entry.key} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          content={({ active, payload }) => {
                            if (!active || !payload || payload.length === 0) return null;
                            const entry = payload[0].payload as (typeof summary.macroData)[number];
                            return (
                              <div className="bg-white border border-zinc-200 rounded-xl shadow-lg px-3 py-2 text-xs">
                                <p className="font-bold text-zinc-900">{entry.name}</p>
                                <p className="text-zinc-600">
                                  {entry.value.toLocaleString()}
                                  {nc.gramsUnit} ({entry.percent}%)
                                </p>
                              </div>
                            );
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>

                    {/* Center Donut Label */}
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className="text-base font-bold text-zinc-900 tabular-nums leading-tight">
                        {summary.totalCalories.toLocaleString()}
                      </span>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                        {nc.caloriesUnit}
                      </span>
                    </div>
                  </div>

                  {/* Macro Legend */}
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-zinc-200/70">
                    {summary.macroData.map((macro) => (
                      <div key={macro.key} className="text-center">
                        <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-700">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: macro.color }}
                          />
                          <span className="truncate">{macro.name}</span>
                        </div>
                        <p className="text-xs font-bold text-zinc-900 tabular-nums">
                          {macro.value}
                          {nc.gramsUnit}{' '}
                          <span className="text-[10px] font-medium text-zinc-500">
                            ({macro.percent}%)
                          </span>
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
};
