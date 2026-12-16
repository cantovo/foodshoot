/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Camera,
  Upload,
  LayoutGrid,
  Settings2,
  Image as ImageIcon,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ChevronRight,
  Download,
  Maximize2,
  Cloud,
  CloudUpload,
  FolderOpen,
  FileText,
  Search,
  X,
  ExternalLink,
  Pencil,
  Check,
  LogOut,
  Tag,
  FileSpreadsheet,
  Sparkles,
  Columns2,
  RefreshCw,
  QrCode,
  ArrowUpDown,
  Wine,
  BookOpen,
  CheckSquare
} from 'lucide-react';
import { motion, AnimatePresence, LayoutGroup, MotionConfig } from 'motion/react';
import {
  DriveFileItem,
  DriveUser,
  getDriveUserInfo,
  getOrCreateStudioFolder,
  listDriveMenuFiles,
  readDriveFileContent,
  requestDriveAccessToken,
  revokeDriveToken,
  uploadBlobToDrive,
  uploadDishImageToDrive
} from './services/googleDrive';
import {
  BeveragePairing,
  CORE_ALLERGENS,
  NutritionEstimate,
  detectAllergensFromText,
  detectDietaryTagsFromText,
  exportMenuToGoogleSheet,
  importMenuFromGoogleSheet,
  inferCategoryFromText,
  inferSpiceLevelFromText,
  normalizeAllergen,
  normalizeCategory,
  normalizeDietaryTag,
  normalizeSpiceLevel
} from './services/googleSheets';
import {
  AllergenBadge,
  BeveragePairingCard,
  CATEGORY_SORT_ORDER,
  ChiliPepperIcon,
  DietaryBadge,
  NutritionBadges,
  SpiceLevelIndicator,
} from './components/MenuBadges';
import { PublicMenuView } from './components/PublicMenuView';
import { QrCodeModal } from './components/QrCodeModal';
import { PdfBrochureModal } from './components/PdfBrochureModal';
import {
  getAllergenLabel,
  getCategoryLabel,
  getDietaryTagLabel,
  getInitialLanguage,
  getStyleLabel,
  Language,
  persistLanguage,
  TEXT,
} from './i18n/translations';
import { LanguageToggle } from './components/LanguageToggle';
import {
  WatermarkControls,
  WatermarkOverlayPreview,
} from './components/WatermarkControls';
import {
  applyWatermarkToDataUrl,
  getWatermarkSignature,
  isWatermarkActive,
  loadWatermarkSettings,
  persistWatermarkSettings,
  WatermarkSettings,
} from './utils/watermark';
import {
  IngredientEditor,
  sanitizeIngredientList,
} from './components/IngredientEditor';
import { MenuNutritionChart } from './components/MenuNutritionChart';
import {
  DishCardItem,
  DishCardView,
  DishCardViewSwitcher,
  loadDishCardView,
  persistDishCardView,
} from './components/DishCardItem';
import {
  BulkTagActionMode,
  BulkTaggingToolbar,
} from './components/BulkTaggingToolbar';

// --- Types ---

type PhotoStyle = 'Rustic/Dark' | 'Bright/Modern' | 'Social Media';
type ImageSize = '1K' | '2K' | '4K';
type DishSortOption =
  | 'default'
  | 'price-asc'
  | 'price-desc'
  | 'name-asc'
  | 'calories-asc'
  | 'calories-desc';

interface StyleShot {
  imageUrl: string;
  driveFileId?: string;
  driveFileUrl?: string;
  savedWatermarkKey?: string;
}

interface Dish {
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
  activeStyle?: PhotoStyle;
  shotsByStyle?: Partial<Record<PhotoStyle, StyleShot>>;
  generatingStyles?: Partial<Record<PhotoStyle, boolean>>;
  savingStylesToDrive?: Partial<Record<PhotoStyle, boolean>>;
  isGenerating?: boolean;
  error?: string;
  driveFileId?: string;
  driveFileUrl?: string;
  savedWatermarkKey?: string;
  isSavingToDrive?: boolean;
}

// --- Constants ---

const ALL_PHOTO_STYLES: PhotoStyle[] = ['Rustic/Dark', 'Bright/Modern', 'Social Media'];

const CORE_DIETARY_TAGS = ['Vegetarian', 'Vegan', 'Gluten-Free', 'Spicy'] as const;
const BULK_DIETARY_OPTIONS = ['Vegetarian', 'Vegan', 'Gluten-Free', 'Spicy', 'Dairy-Free'] as const;
const CORE_CATEGORIES = ['Appetizers', 'Entrees', 'Sides', 'Desserts', 'Beverages'] as const;

const DRIVE_TOKEN_STORAGE_KEY = 'vfp_google_token_v2';

// --- Helper Functions ---

function downloadDataUrl(dataUrl: string, fileName: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function getFileTypeLabel(mimeType: string, lang: Language): string {
  const t = TEXT[lang];
  if (mimeType === 'application/vnd.google-apps.spreadsheet') return t.fileTypeSheet;
  if (mimeType === 'application/vnd.google-apps.document') return t.fileTypeDoc;
  if (mimeType === 'text/markdown') return t.fileTypeMarkdown;
  if (mimeType === 'text/csv') return t.fileTypeCsv;
  return t.fileTypeText;
}

function sanitizeNutrition(raw: any): NutritionEstimate | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const calories = Math.round(Number(raw.calories));
  const proteinG = Math.round(Number(raw.proteinG));
  const carbsG = Math.round(Number(raw.carbsG));
  const fatG = Math.round(Number(raw.fatG));
  if (
    !Number.isFinite(calories) ||
    !Number.isFinite(proteinG) ||
    !Number.isFinite(carbsG) ||
    !Number.isFinite(fatG) ||
    calories <= 0
  ) {
    return undefined;
  }
  return {
    calories: Math.max(0, calories),
    proteinG: Math.max(0, proteinG),
    carbsG: Math.max(0, carbsG),
    fatG: Math.max(0, fatG),
  };
}

function sanitizePairing(raw: any): BeveragePairing | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const wine = String(raw.wine || '').trim();
  const nonAlcoholic = String(raw.nonAlcoholic || '').trim();
  const rationale = String(raw.rationale || '').trim();
  if (!wine && !nonAlcoholic) return undefined;
  return {
    wine,
    nonAlcoholic,
    rationale,
  };
}

function parsePriceValue(price?: string): number | null {
  if (!price) return null;
  const match = price.replace(/,/g, '').match(/\d+(?:\.\d+)?/);
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : null;
}

// --- Header Component ---

interface HeaderProps {
  lang: Language;
  onLangChange: (lang: Language) => void;
  driveUser: DriveUser | null;
  isDriveConnected: boolean;
  isConnectingDrive: boolean;
  onConnectDrive: () => void;
  onDisconnectDrive: () => void;
}

const Header: React.FC<HeaderProps> = ({
  lang,
  onLangChange,
  driveUser,
  isDriveConnected,
  isConnectingDrive,
  onConnectDrive,
  onDisconnectDrive,
}) => {
  const t = TEXT[lang];
  return (
    <header className="border-b border-zinc-200 bg-white/80 backdrop-blur-md sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 bg-zinc-900 rounded-xl flex items-center justify-center text-white shadow-lg shadow-zinc-200 shrink-0">
            <Camera size={20} />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-semibold tracking-tight text-zinc-900 truncate">
              {t.appTitle}
            </h1>
            <p className="text-xs text-zinc-500 font-medium uppercase tracking-wider truncate">
              {t.appSubtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <LanguageToggle lang={lang} onChange={onLangChange} />

          {isDriveConnected ? (
            <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-full">
              <Cloud size={14} className="text-emerald-600 shrink-0" />
              <span className="text-xs font-medium text-emerald-900 max-w-[140px] truncate hidden sm:inline">
                {driveUser?.emailAddress || driveUser?.displayName || t.driveConnectedFallback}
              </span>
              <button
                onClick={onDisconnectDrive}
                title={t.disconnectDriveTitle}
                className="p-1 text-emerald-700 hover:text-emerald-950 rounded-full hover:bg-emerald-100 transition-colors"
              >
                <LogOut size={12} />
              </button>
            </div>
          ) : (
            <button
              onClick={onConnectDrive}
              disabled={isConnectingDrive}
              className="flex items-center gap-2 text-xs font-semibold text-zinc-700 bg-white hover:bg-zinc-50 border border-zinc-200 px-3.5 py-2 rounded-full transition-all shadow-xs disabled:opacity-50"
            >
              {isConnectingDrive ? <Loader2 size={14} className="animate-spin" /> : <Cloud size={14} />}
              <span className="hidden sm:inline">{t.connectDriveBtn}</span>
            </button>
          )}

          <div className="hidden lg:flex items-center gap-2 text-xs font-medium text-zinc-400 bg-zinc-50 px-3 py-1.5 rounded-full border border-zinc-100">
            <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
            {t.modelBadge}
          </div>
        </div>
      </div>
    </header>
  );
};

export default function App() {
  const [lang, setLang] = useState<Language>(() => getInitialLanguage());
  const t = TEXT[lang];

  const [menuText, setMenuText] = useState('');
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [selectedStyle, setSelectedStyle] = useState<PhotoStyle>('Bright/Modern');
  const [selectedSize, setSelectedSize] = useState<ImageSize>('1K');
  const [isParsing, setIsParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Price, category & dietary tag editing state
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [priceDraft, setPriceDraft] = useState('');
  const [editingTagsDishId, setEditingTagsDishId] = useState<string | null>(null);
  const [editingAllergensDishId, setEditingAllergensDishId] = useState<string | null>(null);
  const [editingIngredientsDishId, setEditingIngredientsDishId] = useState<string | null>(null);
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('All');
  const [selectedDietaryFilter, setSelectedDietaryFilter] = useState<string>('All');
  const [minSpiceFilter, setMinSpiceFilter] = useState<number | null>(null);
  const [dishSearchQuery, setDishSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<DishSortOption>('default');
  const [isBulkTagMode, setIsBulkTagMode] = useState(false);
  const [selectedDishIds, setSelectedDishIds] = useState<string[]>([]);

  // Lightbox & Comparison modal state
  const [previewDishId, setPreviewDishId] = useState<string | null>(null);
  const [compareDishId, setCompareDishId] = useState<string | null>(null);
  const [compareLeftStyle, setCompareLeftStyle] = useState<PhotoStyle>('Bright/Modern');
  const [compareRightStyle, setCompareRightStyle] = useState<PhotoStyle>('Rustic/Dark');

  // Google Drive state (kept in memory only, never persisted to Web Storage)
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [driveTokenExpiresAt, setDriveTokenExpiresAt] = useState<number>(0);
  const [driveUser, setDriveUser] = useState<DriveUser | null>(null);
  const [isConnectingDrive, setIsConnectingDrive] = useState(false);
  const [isDrivePickerOpen, setIsDrivePickerOpen] = useState(false);
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [driveSearch, setDriveSearch] = useState('');
  const [driveTypeFilter, setDriveTypeFilter] = useState<'all' | 'sheets' | 'docs'>('all');
  const [isLoadingDriveFiles, setIsLoadingDriveFiles] = useState(false);
  const [isImportingFileId, setIsImportingFileId] = useState<string | null>(null);
  const [isSavingAllToDrive, setIsSavingAllToDrive] = useState(false);
  const [isExportingSheet, setIsExportingSheet] = useState(false);
  const [driveFolderUrl, setDriveFolderUrl] = useState<string | null>(null);
  const [exportedSheetUrl, setExportedSheetUrl] = useState<string | null>(null);

  // QR Digital Menu state
  const [publicMenuId, setPublicMenuId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('menu');
  });
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [publishedMenuId, setPublishedMenuId] = useState<string | null>(null);
  const [qrRestaurantName, setQrRestaurantName] = useState(() => TEXT[getInitialLanguage()].qrModal.defaultRestaurantName);
  const [qrSubtitle, setQrSubtitle] = useState(() => TEXT[getInitialLanguage()].qrModal.defaultSubtitle);

  // Watermark settings
  const [watermarkSettings, setWatermarkSettings] = useState<WatermarkSettings>(() =>
    loadWatermarkSettings()
  );
  const watermarkSignature = getWatermarkSignature(watermarkSettings);

  useEffect(() => {
    persistWatermarkSettings(watermarkSettings);
  }, [watermarkSettings]);

  const [dishCardView, setDishCardView] = useState<DishCardView>(() => loadDishCardView());

  useEffect(() => {
    persistDishCardView(dishCardView);
  }, [dishCardView]);

  const handleLanguageChange = (nextLang: Language) => {
    setLang(nextLang);
    persistLanguage(nextLang);
    setQrRestaurantName((prev) =>
      prev === TEXT.en.qrModal.defaultRestaurantName || prev === TEXT.zh.qrModal.defaultRestaurantName
        ? TEXT[nextLang].qrModal.defaultRestaurantName
        : prev
    );
    setQrSubtitle((prev) =>
      prev === TEXT.en.qrModal.defaultSubtitle || prev === TEXT.zh.qrModal.defaultSubtitle
        ? TEXT[nextLang].qrModal.defaultSubtitle
        : prev
    );
  };

  useEffect(() => {
    persistLanguage(lang);
  }, [lang]);

  useEffect(() => {
    const handlePopState = () => {
      setPublicMenuId(new URLSearchParams(window.location.search).get('menu'));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (publicMenuId) return;
    // Clear any legacy token previously stored in sessionStorage
    try {
      sessionStorage.removeItem(DRIVE_TOKEN_STORAGE_KEY);
    } catch {
      // Ignore storage access errors
    }
  }, [publicMenuId]);

  const ensureDriveToken = async (): Promise<string> => {
    if (driveToken && Date.now() < driveTokenExpiresAt - 60_000) {
      return driveToken;
    }
    setIsConnectingDrive(true);
    setError(null);
    try {
      const { accessToken, expiresAt } = await requestDriveAccessToken('select_account');
      setDriveToken(accessToken);
      setDriveTokenExpiresAt(expiresAt);
      const user = await getDriveUserInfo(accessToken);
      setDriveUser(user);
      return accessToken;
    } finally {
      setIsConnectingDrive(false);
    }
  };

  const handleConnectDrive = async () => {
    try {
      await ensureDriveToken();
      setStatusNotice(t.notices.driveConnected);
    } catch (err: any) {
      setError(err?.message || t.notices.driveConnectFailed);
    }
  };

  const handleDisconnectDrive = async () => {
    if (driveToken) {
      await revokeDriveToken(driveToken);
    }
    setDriveToken(null);
    setDriveTokenExpiresAt(0);
    setDriveUser(null);
    setDriveFolderUrl(null);
    setExportedSheetUrl(null);
    setStatusNotice(t.notices.driveDisconnected);
  };

  const handleDriveAuthFailure = () => {
    setDriveToken(null);
    setDriveTokenExpiresAt(0);
    setDriveUser(null);
    setError(t.notices.driveExpired);
  };

  const fetchDriveFiles = async (token: string, search: string) => {
    setIsLoadingDriveFiles(true);
    try {
      const files = await listDriveMenuFiles(token, search);
      setDriveFiles(files);
    } catch (err: any) {
      if (err?.message === 'DRIVE_UNAUTHORIZED') {
        handleDriveAuthFailure();
        setIsDrivePickerOpen(false);
      } else {
        setError(err?.message || t.notices.driveLoadFailed);
      }
    } finally {
      setIsLoadingDriveFiles(false);
    }
  };

  const openDriveMenuPicker = async () => {
    setError(null);
    try {
      const token = await ensureDriveToken();
      setIsDrivePickerOpen(true);
      await fetchDriveFiles(token, driveSearch);
    } catch (err: any) {
      setError(err?.message || t.notices.driveOpenFailed);
    }
  };

  const handleImportDriveFile = async (file: DriveFileItem) => {
    if (!driveToken) return;
    setIsImportingFileId(file.id);
    setError(null);
    setExportedSheetUrl(null);
    try {
      if (file.mimeType === 'application/vnd.google-apps.spreadsheet') {
        const result = await importMenuFromGoogleSheet(driveToken, file.id);
        setMenuText(result.rawMenuText);
        if (result.dishes.length > 0) {
          setSelectedCategoryFilter('All');
          setSelectedDietaryFilter('All');
          setMinSpiceFilter(null);
          setDishSearchQuery('');
          setSelectedDishIds([]);
          setIsBulkTagMode(false);
          setPublishedMenuId(null);
          const importedDishes: Dish[] = result.dishes.map((d, i) => ({
            id: `dish-${Date.now()}-${i}`,
            name: d.name,
            description: d.description,
            price: d.price,
            category: d.category || inferCategoryFromText(`${d.name} ${d.description}`),
            dietaryTags: d.dietaryTags || [],
            allergens:
              d.allergens ||
              detectAllergensFromText(`${d.name} ${d.description} ${(d.ingredients || []).join(' ')}`),
            spiceLevel: d.spiceLevel,
            ingredients: sanitizeIngredientList(d.ingredients),
            isGenerating: false,
            isEstimatingNutrition: true,
            isSuggestingPairing: true,
          }));
          setDishes(importedDishes);
          void estimateNutritionForDishes(importedDishes);
          void suggestPairingForDishes(importedDishes);
          setStatusNotice(t.notices.sheetImportedCount(result.dishes.length, result.title));
        } else {
          setStatusNotice(t.notices.sheetEmpty(result.title));
        }
      } else {
        const content = await readDriveFileContent(driveToken, file);
        setMenuText(content);
        setStatusNotice(t.notices.docImported(file.name));
      }
      setIsDrivePickerOpen(false);
    } catch (err: any) {
      if (err?.message === 'DRIVE_UNAUTHORIZED') {
        handleDriveAuthFailure();
        setIsDrivePickerOpen(false);
      } else if (err?.message === 'SHEETS_SCOPE_REQUIRED') {
        try {
          const { accessToken, expiresAt } = await requestDriveAccessToken('consent');
          setDriveToken(accessToken);
          setDriveTokenExpiresAt(expiresAt);
          const result = await importMenuFromGoogleSheet(accessToken, file.id);
          setMenuText(result.rawMenuText);
          if (result.dishes.length > 0) {
            setSelectedCategoryFilter('All');
            setSelectedDietaryFilter('All');
            setMinSpiceFilter(null);
            setDishSearchQuery('');
            setSelectedDishIds([]);
            setIsBulkTagMode(false);
            setPublishedMenuId(null);
            const importedDishes: Dish[] = result.dishes.map((d, i) => ({
              id: `dish-${Date.now()}-${i}`,
              name: d.name,
              description: d.description,
              price: d.price,
              category: d.category || inferCategoryFromText(`${d.name} ${d.description}`),
              dietaryTags: d.dietaryTags || [],
              allergens:
                d.allergens ||
                detectAllergensFromText(`${d.name} ${d.description} ${(d.ingredients || []).join(' ')}`),
              spiceLevel: d.spiceLevel,
              ingredients: sanitizeIngredientList(d.ingredients),
              isGenerating: false,
              isEstimatingNutrition: true,
              isSuggestingPairing: true,
            }));
            setDishes(importedDishes);
            void estimateNutritionForDishes(importedDishes);
            void suggestPairingForDishes(importedDishes);
          }
          setIsDrivePickerOpen(false);
          setStatusNotice(t.notices.sheetImported(result.title));
        } catch (reauthErr: any) {
          setError(reauthErr?.message || t.notices.sheetsPermissionRequired);
        }
      } else {
        setError(err?.message || t.notices.driveReadFailed(file.name));
      }
    } finally {
      setIsImportingFileId(null);
    }
  };

  const estimateNutritionForDishes = async (targetDishes: Dish[]) => {
    if (targetDishes.length === 0) return;
    const targetIds = new Set(targetDishes.map(d => d.id));
    setDishes(prev =>
      prev.map(d => (targetIds.has(d.id) ? { ...d, isEstimatingNutrition: true } : d))
    );

    try {
      const payload = targetDishes.map((d, index) => ({
        index,
        name: d.name,
        description: d.description,
        ingredients: d.ingredients || [],
      }));

      const res = await fetch('/api/ai/estimate-nutrition', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dishes: payload }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.code === 'API_KEY_INVALID' || res.status === 401) {
          setError(t.notices.apiKeyInvalid);
        }
        setDishes(prev =>
          prev.map(d => (targetIds.has(d.id) ? { ...d, isEstimatingNutrition: false } : d))
        );
        return;
      }

      const estimates = Array.isArray(data.estimates) ? data.estimates : [];
      const byId = new Map<string, NutritionEstimate>();
      const ingredientsById = new Map<string, string[]>();
      if (Array.isArray(estimates)) {
        for (const item of estimates) {
          const target = targetDishes[Number(item.index)];
          const parsed = sanitizeNutrition(item);
          if (target && parsed) {
            byId.set(target.id, parsed);
          }
          if (target && Array.isArray(item.ingredients)) {
            const sanitized = sanitizeIngredientList(item.ingredients);
            if (sanitized.length > 0) {
              ingredientsById.set(target.id, sanitized);
            }
          }
        }
      }

      setDishes(prev =>
        prev.map(d => {
          if (!targetIds.has(d.id)) return d;
          const hadIngredients = Boolean(d.ingredients && d.ingredients.length > 0);
          const nextIngredients = hadIngredients
            ? d.ingredients
            : ingredientsById.get(d.id) || d.ingredients;
          const addedAllergens =
            !hadIngredients && nextIngredients && nextIngredients.length > 0
              ? detectAllergensFromText(nextIngredients.join(' '))
              : [];
          return {
            ...d,
            nutrition: byId.get(d.id) || d.nutrition,
            ingredients: nextIngredients,
            allergens:
              addedAllergens.length > 0
                ? Array.from(new Set([...(d.allergens || []), ...addedAllergens]))
                : d.allergens,
            isEstimatingNutrition: false,
          };
        })
      );
    } catch (err) {
      console.error('Nutrition estimation error:', err);
      setDishes(prev =>
        prev.map(d => (targetIds.has(d.id) ? { ...d, isEstimatingNutrition: false } : d))
      );
    }
  };

  const suggestPairingForDishes = async (targetDishes: Dish[]) => {
    if (targetDishes.length === 0) return;
    const targetIds = new Set(targetDishes.map(d => d.id));
    setDishes(prev =>
      prev.map(d => (targetIds.has(d.id) ? { ...d, isSuggestingPairing: true } : d))
    );

    try {
      const payload = targetDishes.map((d, index) => ({
        index,
        name: d.name,
        category: d.category || 'Entrees',
        description: d.description,
        ingredients: d.ingredients || [],
        dietaryTags: d.dietaryTags || [],
        spiceLevel: d.spiceLevel || 0,
      }));

      const res = await fetch('/api/ai/suggest-pairings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dishes: payload, lang }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.code === 'API_KEY_INVALID' || res.status === 401) {
          setError(t.notices.apiKeyInvalid);
        }
        setDishes(prev =>
          prev.map(d => (targetIds.has(d.id) ? { ...d, isSuggestingPairing: false } : d))
        );
        return;
      }

      const recommendations = Array.isArray(data.recommendations) ? data.recommendations : [];
      const byId = new Map<string, BeveragePairing>();
      if (Array.isArray(recommendations)) {
        for (const item of recommendations) {
          const target = targetDishes[Number(item.index)];
          const parsed = sanitizePairing(item);
          if (target && parsed) {
            byId.set(target.id, parsed);
          }
        }
      }

      setDishes(prev =>
        prev.map(d =>
          targetIds.has(d.id)
            ? {
                ...d,
                pairing: byId.get(d.id) || d.pairing,
                isSuggestingPairing: false,
              }
            : d
        )
      );
    } catch (err) {
      console.error('Beverage pairing error:', err);
      setDishes(prev =>
        prev.map(d => (targetIds.has(d.id) ? { ...d, isSuggestingPairing: false } : d))
      );
    }
  };

  const parseMenu = async () => {
    if (!menuText.trim()) return;
    setIsParsing(true);
    setError(null);
    setStatusNotice(null);
    setSelectedCategoryFilter('All');
    setSelectedDietaryFilter('All');
    setMinSpiceFilter(null);
    setDishSearchQuery('');
    setSelectedDishIds([]);
    setIsBulkTagMode(false);
    setPublishedMenuId(null);

    try {
      const res = await fetch('/api/ai/parse-menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ menuText, lang }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(
          data.code === 'API_KEY_INVALID' || res.status === 401
            ? t.notices.apiKeyInvalid
            : data.error || t.notices.parseFailed
        );
        return;
      }

      const parsedDishes = Array.isArray(data.dishes) ? data.dishes : [];
      setDishes(parsedDishes.map((d: any, i: number) => {
        const name = String(d.name || '').trim();
        const description = String(d.description || '').trim();
        const rawCategory = String(d.category || '').trim();
        const category = rawCategory
          ? normalizeCategory(rawCategory)
          : inferCategoryFromText(`${name} ${description}`);
        const ingredients = sanitizeIngredientList(d.ingredients);
        const rawTags: string[] = Array.isArray(d.dietaryTags) ? d.dietaryTags : [];
        const normalizedAiTags = rawTags
          .map((t) => normalizeDietaryTag(String(t)))
          .filter((t): t is string => Boolean(t));
        const heuristicTags = detectDietaryTagsFromText(`${name} ${description} ${ingredients.join(' ')}`);
        const dietaryTags = Array.from(new Set([...normalizedAiTags, ...heuristicTags]));

        const rawAllergens: string[] = Array.isArray(d.allergens) ? d.allergens : [];
        const normalizedAiAllergens = rawAllergens
          .map((a) => normalizeAllergen(String(a)))
          .filter((a): a is string => Boolean(a));
        const heuristicAllergens = detectAllergensFromText(`${name} ${description} ${ingredients.join(' ')}`);
        const allergens = Array.from(new Set([...normalizedAiAllergens, ...heuristicAllergens]));

        const spiceLevel =
          normalizeSpiceLevel(d.spiceLevel) ??
          inferSpiceLevelFromText(`${name} ${description} ${ingredients.join(' ')}`, dietaryTags);
        if (spiceLevel && spiceLevel >= 1 && !dietaryTags.includes('Spicy')) {
          dietaryTags.push('Spicy');
        }

        return {
          id: `dish-${Date.now()}-${i}`,
          name,
          description,
          category,
          price: typeof d.price === 'string' && d.price.trim() ? d.price.trim() : undefined,
          ingredients,
          dietaryTags,
          allergens,
          spiceLevel,
          nutrition: sanitizeNutrition(d.nutrition),
          pairing: sanitizePairing(d.pairing),
          isGenerating: false,
        };
      }));
    } catch (err) {
      console.error(err);
      setError(t.notices.parseFailed);
    } finally {
      setIsParsing(false);
    }
  };

  const updateDishCategory = (dishId: string, category: string) => {
    setDishes(prev =>
      prev.map(d => (d.id === dishId ? { ...d, category } : d))
    );
  };

  const updateDishIngredients = (dishId: string, nextIngredients: string[]) => {
    setDishes(prev =>
      prev.map(d => {
        if (d.id !== dishId) return d;
        const sanitized = sanitizeIngredientList(nextIngredients);
        const existingLower = new Set((d.ingredients || []).map((item) => item.toLowerCase()));
        const addedIngredients = sanitized.filter((item) => !existingLower.has(item.toLowerCase()));
        const detectedFromAdded =
          addedIngredients.length > 0 ? detectAllergensFromText(addedIngredients.join(' ')) : [];
        const nextAllergens =
          detectedFromAdded.length > 0
            ? Array.from(new Set([...(d.allergens || []), ...detectedFromAdded]))
            : d.allergens;
        return {
          ...d,
          ingredients: sanitized,
          allergens: nextAllergens,
        };
      })
    );
  };

  const toggleDietaryTag = (dishId: string, tag: string) => {
    setDishes(prev =>
      prev.map(d => {
        if (d.id !== dishId) return d;
        const current = d.dietaryTags || [];
        const exists = current.includes(tag);
        const nextTags = exists ? current.filter(t => t !== tag) : [...current, tag];
        let nextSpice = d.spiceLevel;
        if (tag === 'Spicy') {
          nextSpice = exists ? undefined : d.spiceLevel || 2;
        }
        return {
          ...d,
          dietaryTags: nextTags,
          spiceLevel: nextSpice,
        };
      })
    );
  };

  const toggleAllergen = (dishId: string, allergen: string) => {
    setDishes(prev =>
      prev.map(d => {
        if (d.id !== dishId) return d;
        const current = d.allergens || [];
        const exists = current.includes(allergen);
        return {
          ...d,
          allergens: exists ? current.filter(a => a !== allergen) : [...current, allergen],
        };
      })
    );
  };

  const toggleSelectDish = (dishId: string) => {
    if (!selectedDishIds.includes(dishId)) {
      setIsBulkTagMode(true);
    }
    setSelectedDishIds((prev) =>
      prev.includes(dishId)
        ? prev.filter((id) => id !== dishId)
        : [...prev, dishId]
    );
  };

  const selectAllVisibleDishes = (visibleIds: string[]) => {
    if (visibleIds.length === 0) return;
    setIsBulkTagMode(true);
    setSelectedDishIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
  };

  const clearDishSelection = () => {
    setSelectedDishIds([]);
  };

  const closeBulkTagging = () => {
    setIsBulkTagMode(false);
    setSelectedDishIds([]);
  };

  const applyBulkTags = ({
    mode,
    dietaryTags,
    allergens,
  }: {
    mode: BulkTagActionMode;
    dietaryTags: string[];
    allergens: string[];
  }) => {
    const totalTags = dietaryTags.length + allergens.length;
    if (totalTags === 0) return;

    const targetIds = new Set(selectedDishIds);
    const affectedCount = dishes.filter((d) => targetIds.has(d.id)).length;
    if (affectedCount === 0) return;

    const dietarySet = new Set(dietaryTags);
    const allergenSet = new Set(allergens);

    setDishes((prev) =>
      prev.map((d) => {
        if (!targetIds.has(d.id)) return d;
        const currentDietary = d.dietaryTags || [];
        const currentAllergens = d.allergens || [];

        if (mode === 'add') {
          const nextDietary = Array.from(new Set([...currentDietary, ...dietaryTags]));
          const nextAllergens = Array.from(new Set([...currentAllergens, ...allergens]));
          const nextSpiceLevel = dietarySet.has('Spicy')
            ? d.spiceLevel || 2
            : d.spiceLevel;
          return {
            ...d,
            dietaryTags: nextDietary,
            allergens: nextAllergens,
            spiceLevel: nextSpiceLevel,
          };
        }

        const nextDietary = currentDietary.filter((tag) => !dietarySet.has(tag));
        const nextAllergens = currentAllergens.filter((a) => !allergenSet.has(a));
        const nextSpiceLevel = dietarySet.has('Spicy') ? undefined : d.spiceLevel;
        return {
          ...d,
          dietaryTags: nextDietary,
          allergens: nextAllergens,
          spiceLevel: nextSpiceLevel,
        };
      })
    );

    setStatusNotice(
      mode === 'add'
        ? t.bulkTagging.appliedAddNotice(totalTags, affectedCount)
        : t.bulkTagging.appliedRemoveNotice(totalTags, affectedCount)
    );
  };

  const updateDishSpiceLevel = (dishId: string, level: number) => {
    const normalized = level >= 1 ? Math.min(5, Math.round(level)) : undefined;
    setDishes(prev =>
      prev.map(d => {
        if (d.id !== dishId) return d;
        const currentTags = d.dietaryTags || [];
        const nextTags = normalized
          ? currentTags.includes('Spicy')
            ? currentTags
            : [...currentTags, 'Spicy']
          : currentTags.filter(t => t !== 'Spicy');
        return {
          ...d,
          spiceLevel: normalized,
          dietaryTags: nextTags,
        };
      })
    );
  };

  const startEditingPrice = (dish: Dish) => {
    setEditingPriceId(dish.id);
    setPriceDraft(dish.price || '');
  };

  const savePrice = (dishId: string) => {
    const trimmed = priceDraft.trim();
    setDishes(prev =>
      prev.map(d => (d.id === dishId ? { ...d, price: trimmed || undefined } : d))
    );
    setEditingPriceId(null);
    setPriceDraft('');
  };

  const generateImage = async (
    dishId: string,
    styleOverride?: PhotoStyle,
    setAsPrimary = true
  ) => {
    const dish = dishes.find(d => d.id === dishId);
    if (!dish) return;
    const targetStyle = styleOverride || selectedStyle;

    setDishes(prev =>
      prev.map(d =>
        d.id === dishId
          ? {
              ...d,
              isGenerating: setAsPrimary || !d.imageUrl ? true : d.isGenerating,
              generatingStyles: {
                ...(d.generatingStyles || {}),
                [targetStyle]: true,
              },
              error: undefined,
              ...(setAsPrimary
                ? { driveFileId: undefined, driveFileUrl: undefined, savedWatermarkKey: undefined }
                : {}),
            }
          : d
      )
    );

    try {
      const res = await fetch('/api/ai/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: dish.name,
          description: dish.description,
          ingredients: dish.ingredients || [],
          style: targetStyle,
          imageSize: selectedSize,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const isInvalidKey = data.code === 'API_KEY_INVALID' || res.status === 401;
        const msg = isInvalidKey
          ? t.notices.apiKeyInvalid
          : data.error || t.notices.generationFailed;
        if (isInvalidKey) {
          setError(t.notices.apiKeyInvalid);
        }
        setDishes(prev =>
          prev.map(d =>
            d.id === dishId
              ? {
                  ...d,
                  isGenerating: setAsPrimary ? false : d.isGenerating,
                  generatingStyles: {
                    ...(d.generatingStyles || {}),
                    [targetStyle]: false,
                  },
                  error: msg,
                }
              : d
          )
        );
        return;
      }

      const imageUrl = typeof data.imageUrl === 'string' ? data.imageUrl : '';

      if (imageUrl) {
        setDishes(prev =>
          prev.map(d => {
            if (d.id !== dishId) return d;
            const shouldMakePrimary = setAsPrimary || !d.imageUrl;
            const nextShots: Partial<Record<PhotoStyle, StyleShot>> = {
              ...(d.shotsByStyle || {}),
              [targetStyle]: { imageUrl },
            };
            return {
              ...d,
              shotsByStyle: nextShots,
              generatingStyles: {
                ...(d.generatingStyles || {}),
                [targetStyle]: false,
              },
              isGenerating: shouldMakePrimary ? false : d.isGenerating,
              ...(shouldMakePrimary
                ? {
                    imageUrl,
                    activeStyle: targetStyle,
                    driveFileId: undefined,
                    driveFileUrl: undefined,
                  }
                : {}),
            };
          })
        );
      } else {
        throw new Error("No image data returned");
      }
    } catch (err: any) {
      console.error(err);
      const errorMessage = t.notices.generationFailed;
      setDishes(prev =>
        prev.map(d =>
          d.id === dishId
            ? {
                ...d,
                isGenerating: setAsPrimary ? false : d.isGenerating,
                generatingStyles: {
                  ...(d.generatingStyles || {}),
                  [targetStyle]: false,
                },
                error: errorMessage,
              }
            : d
        )
      );
    }
  };

  const generateAll = async () => {
    for (const dish of dishes) {
      if (!dish.imageUrl) {
        await generateImage(dish.id, selectedStyle, true);
      }
    }
  };

  const openCompareModal = (dish: Dish) => {
    const generatedStyles = ALL_PHOTO_STYLES.filter((s) => Boolean(dish.shotsByStyle?.[s]?.imageUrl));
    if (generatedStyles.length >= 2) {
      setCompareLeftStyle(generatedStyles[0]);
      setCompareRightStyle(generatedStyles[1]);
    } else {
      const primary = dish.activeStyle || selectedStyle;
      const alternate = ALL_PHOTO_STYLES.find((s) => s !== primary) || 'Rustic/Dark';
      setCompareLeftStyle(primary);
      setCompareRightStyle(alternate);
    }
    setCompareDishId(dish.id);
  };

  const setDishPrimaryStyle = (dishId: string, style: PhotoStyle) => {
    setDishes(prev =>
      prev.map(d => {
        if (d.id !== dishId) return d;
        const shot = d.shotsByStyle?.[style];
        if (!shot?.imageUrl) return d;
        return {
          ...d,
          imageUrl: shot.imageUrl,
          activeStyle: style,
          driveFileId: shot.driveFileId,
          driveFileUrl: shot.driveFileUrl,
          savedWatermarkKey: shot.savedWatermarkKey,
        };
      })
    );
  };

  const prepareDishImageForExport = async (rawDataUrl: string): Promise<string> => {
    if (!isWatermarkActive(watermarkSettings)) {
      return rawDataUrl;
    }
    return applyWatermarkToDataUrl(rawDataUrl, watermarkSettings);
  };

  const handleDownloadDishImage = async (rawDataUrl: string, fileName: string) => {
    try {
      const exportDataUrl = await prepareDishImageForExport(rawDataUrl);
      downloadDataUrl(exportDataUrl, fileName);
    } catch (err: any) {
      setError(err?.message || t.watermark.renderError);
    }
  };

  const shootComparisonPair = async (dishId: string) => {
    const dish = dishes.find(d => d.id === dishId);
    if (!dish) return;
    const stylesToShoot = Array.from(new Set([compareLeftStyle, compareRightStyle])).filter(
      (s) => !dish.shotsByStyle?.[s]?.imageUrl && !dish.generatingStyles?.[s]
    );
    await Promise.all(
      stylesToShoot.map((style, idx) =>
        generateImage(dishId, style, !dish.imageUrl && idx === 0)
      )
    );
  };

  const saveDishToDrive = async (
    dishId: string,
    existingFolderId?: string,
    tokenOverride?: string,
    styleOverride?: PhotoStyle
  ) => {
    const dish = dishes.find(d => d.id === dishId);
    const targetStyle = styleOverride || dish?.activeStyle || selectedStyle;
    const targetImageUrl = styleOverride
      ? dish?.shotsByStyle?.[styleOverride]?.imageUrl
      : dish?.imageUrl;

    if (!dish || !targetImageUrl) return;

    const isPrimaryTarget =
      !styleOverride || styleOverride === (dish.activeStyle || selectedStyle);

    setDishes(prev =>
      prev.map(d =>
        d.id === dishId
          ? {
              ...d,
              isSavingToDrive: isPrimaryTarget ? true : d.isSavingToDrive,
              savingStylesToDrive: {
                ...(d.savingStylesToDrive || {}),
                [targetStyle]: true,
              },
              error: undefined,
            }
          : d
      )
    );

    try {
      const token = tokenOverride || (await ensureDriveToken());
      const folderId = existingFolderId || (await getOrCreateStudioFolder(token));
      setDriveFolderUrl(`https://drive.google.com/drive/folders/${folderId}`);

      const exportDataUrl = await prepareDishImageForExport(targetImageUrl);

      const uploaded = await uploadDishImageToDrive(token, {
        dataUrl: exportDataUrl,
        dishName: dish.name,
        price: dish.price,
        description: dish.description,
        style: targetStyle,
        folderId,
      });
      const driveFileUrl =
        uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`;

      setDishes(prev =>
        prev.map(d => {
          if (d.id !== dishId) return d;
          const existingShot = d.shotsByStyle?.[targetStyle];
          const updatedShots = existingShot
            ? {
                ...(d.shotsByStyle || {}),
                [targetStyle]: {
                  ...existingShot,
                  driveFileId: uploaded.id,
                  driveFileUrl,
                  savedWatermarkKey: watermarkSignature,
                },
              }
            : d.shotsByStyle;

          return {
            ...d,
            shotsByStyle: updatedShots,
            savingStylesToDrive: {
              ...(d.savingStylesToDrive || {}),
              [targetStyle]: false,
            },
            ...(isPrimaryTarget
              ? {
                  isSavingToDrive: false,
                  driveFileId: uploaded.id,
                  driveFileUrl,
                  savedWatermarkKey: watermarkSignature,
                }
              : {}),
          };
        })
      );
    } catch (err: any) {
      if (err?.message === 'DRIVE_UNAUTHORIZED') {
        handleDriveAuthFailure();
      }
      setDishes(prev =>
        prev.map(d =>
          d.id === dishId
            ? {
                ...d,
                isSavingToDrive: isPrimaryTarget ? false : d.isSavingToDrive,
                savingStylesToDrive: {
                  ...(d.savingStylesToDrive || {}),
                  [targetStyle]: false,
                },
                error: err?.message || t.notices.driveUploadFailed,
              }
            : d
        )
      );
    }
  };

  const saveAllToDrive = async () => {
    const generatedDishes = dishes.filter(d => Boolean(d.imageUrl));
    if (generatedDishes.length === 0) return;

    setIsSavingAllToDrive(true);
    setError(null);
    try {
      const token = await ensureDriveToken();
      const folderId = await getOrCreateStudioFolder(token);
      setDriveFolderUrl(`https://drive.google.com/drive/folders/${folderId}`);

      let savedCount = 0;
      for (const dish of generatedDishes) {
        if (!dish.driveFileId || dish.savedWatermarkKey !== watermarkSignature) {
          await saveDishToDrive(dish.id, folderId, token);
          savedCount++;
        }
      }

      // Also save a clean menu catalog summary grouped by category with dish names, prices, ingredients, dietary tags, and nutrition estimates
      const catalogLines = dishes.map(d => {
        const categoryPrefix = d.category ? `[${getCategoryLabel(d.category, lang)}] ` : '';
        const priceSegment = d.price ? ` — ${d.price}` : '';
        const tagsSegment =
          d.dietaryTags && d.dietaryTags.length > 0
            ? ` (${d.dietaryTags.map((tag) => getDietaryTagLabel(tag, lang)).join(', ')})`
            : '';
        const ingredientsSegment =
          d.ingredients && d.ingredients.length > 0
            ? `\n${t.ingredientsLabel}: ${d.ingredients.join(', ')}`
            : '';
        const allergensSegment =
          d.allergens && d.allergens.length > 0
            ? `\n${t.allergensLabel}: ${d.allergens.map((a) => getAllergenLabel(a, lang)).join(', ')}`
            : '';
        const spiceSegment =
          d.spiceLevel && d.spiceLevel >= 1
            ? `\n${t.spiceLevelLabel} ${t.spiceLevelTooltip(d.spiceLevel)}`
            : '';
        const nutritionSegment = d.nutrition
          ? `\n${t.nutritionKcal(d.nutrition.calories)} | ${t.nutritionProtein(d.nutrition.proteinG)} | ${t.nutritionCarbs(d.nutrition.carbsG)} | ${t.nutritionFats(d.nutrition.fatG)}`
          : '';
        const pairingSegment =
          d.pairing && (d.pairing.wine || d.pairing.nonAlcoholic)
            ? `\n${t.pairingLabel}: ${[
                d.pairing.wine ? `${t.winePairingLabel}: ${d.pairing.wine}` : '',
                d.pairing.nonAlcoholic
                  ? `${t.nonAlcoholicPairingLabel}: ${d.pairing.nonAlcoholic}`
                  : '',
              ]
                .filter(Boolean)
                .join(' | ')}${d.pairing.rationale ? ` — ${d.pairing.rationale}` : ''}`
            : '';
        return `${categoryPrefix}${d.name}${priceSegment}${tagsSegment}\n${d.description}${ingredientsSegment}${allergensSegment}${spiceSegment}${nutritionSegment}${pairingSegment}\n`;
      });
      const catalogContent = `${t.appTitle} (${getStyleLabel(selectedStyle, lang)})\n${new Date().toLocaleString()}\n\n${catalogLines.join('\n')}`;

      await uploadBlobToDrive(token, {
        blob: new Blob([catalogContent], { type: 'text/plain' }),
        fileName: `Menu Catalog (${new Date().toISOString().slice(0, 10)}).txt`,
        mimeType: 'text/plain',
        folderId,
      });

      setStatusNotice(
        savedCount > 0 ? t.notices.savedAllWithCount(savedCount) : t.notices.savedCatalogOnly
      );
    } catch (err: any) {
      if (err?.message === 'DRIVE_UNAUTHORIZED') {
        handleDriveAuthFailure();
      } else {
        setError(err?.message || t.notices.saveAllFailed);
      }
    } finally {
      setIsSavingAllToDrive(false);
    }
  };

  const handleExportToGoogleSheet = async () => {
    if (dishes.length === 0) return;
    setIsExportingSheet(true);
    setError(null);
    setExportedSheetUrl(null);

    try {
      let token = await ensureDriveToken();
      const folderId = await getOrCreateStudioFolder(token);
      setDriveFolderUrl(`https://drive.google.com/drive/folders/${folderId}`);

      const updatedUrls = new Map<string, string>();
      for (const dish of dishes) {
        if (dish.driveFileUrl && dish.savedWatermarkKey === watermarkSignature) {
          updatedUrls.set(dish.id, dish.driveFileUrl);
        } else if (dish.imageUrl) {
          const exportDataUrl = await prepareDishImageForExport(dish.imageUrl);
          const targetStyle = dish.activeStyle || selectedStyle;
          const uploaded = await uploadDishImageToDrive(token, {
            dataUrl: exportDataUrl,
            dishName: dish.name,
            price: dish.price,
            description: dish.description,
            style: targetStyle,
            folderId,
          });
          const url = uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`;
          updatedUrls.set(dish.id, url);
          setDishes(prev =>
            prev.map(d =>
              d.id === dish.id
                ? {
                    ...d,
                    driveFileId: uploaded.id,
                    driveFileUrl: url,
                    savedWatermarkKey: watermarkSignature,
                    isSavingToDrive: false,
                  }
                : d
            )
          );
        }
      }

      const exportPayload = dishes.map(d => ({
        name: d.name,
        category: getCategoryLabel(d.category || 'Entrees', lang),
        price: d.price,
        description: d.description,
        ingredients: d.ingredients || [],
        dietaryTags: (d.dietaryTags || []).map((tag) => getDietaryTagLabel(tag, lang)),
        allergens: (d.allergens || []).map((a) => getAllergenLabel(a, lang)),
        spiceLevel: d.spiceLevel,
        nutrition: d.nutrition,
        pairing: d.pairing,
        style: getStyleLabel(selectedStyle, lang),
        resolution: selectedSize,
        driveFileUrl: updatedUrls.get(d.id) || d.driveFileUrl,
        hasImage: Boolean(d.imageUrl),
      }));

      let sheetResult;
      try {
        sheetResult = await exportMenuToGoogleSheet(token, {
          dishes: exportPayload,
          folderId,
          lang,
        });
      } catch (err: any) {
        if (err?.message === 'SHEETS_SCOPE_REQUIRED') {
          const refreshed = await requestDriveAccessToken('consent');
          token = refreshed.accessToken;
          setDriveToken(token);
          setDriveTokenExpiresAt(refreshed.expiresAt);
          sheetResult = await exportMenuToGoogleSheet(token, {
            dishes: exportPayload,
            folderId,
            lang,
          });
        } else {
          throw err;
        }
      }

      setExportedSheetUrl(sheetResult.spreadsheetUrl);
      setStatusNotice(t.notices.exportedSheet(dishes.length, sheetResult.title));
    } catch (err: any) {
      if (err?.message === 'DRIVE_UNAUTHORIZED') {
        handleDriveAuthFailure();
      } else {
        setError(err?.message || t.notices.exportSheetFailed);
      }
    } finally {
      setIsExportingSheet(false);
    }
  };

  const handleSaveQrCardToDrive = async (blob: Blob, fileName: string): Promise<string | null> => {
    try {
      const token = await ensureDriveToken();
      const folderId = await getOrCreateStudioFolder(token);
      setDriveFolderUrl(`https://drive.google.com/drive/folders/${folderId}`);
      const uploaded = await uploadBlobToDrive(token, {
        blob,
        fileName,
        mimeType: 'image/png',
        folderId,
      });
      return uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`;
    } catch (err: any) {
      if (err?.message === 'DRIVE_UNAUTHORIZED') {
        handleDriveAuthFailure();
        return null;
      }
      throw err;
    }
  };

  const exitPublicMenuView = () => {
    const cleanUrl = `${window.location.origin}${window.location.pathname}`;
    window.history.pushState({}, '', cleanUrl);
    setPublicMenuId(null);
  };

  if (publicMenuId) {
    return (
      <PublicMenuView
        menuId={publicMenuId}
        onExitToStudio={exitPublicMenuView}
        lang={lang}
        onLangChange={handleLanguageChange}
      />
    );
  }

  const generatedCount = dishes.filter(d => Boolean(d.imageUrl)).length;
  const previewDish = dishes.find(d => d.id === previewDishId) || null;
  const compareDish = dishes.find(d => d.id === compareDishId) || null;
  const availableCategories: string[] = Array.from(
    new Set<string>(dishes.map(d => d.category || 'Entrees'))
  ).sort((a, b) => (CATEGORY_SORT_ORDER[a] ?? 99) - (CATEGORY_SORT_ORDER[b] ?? 99));
  const availableDietaryTags: string[] = Array.from(
    new Set<string>(dishes.flatMap(d => d.dietaryTags || []))
  );
  const normalizedSearchQuery = dishSearchQuery.trim().toLowerCase();
  const visibleDishes = dishes.filter((d) => {
    const matchesCategory =
      selectedCategoryFilter === 'All' || (d.category || 'Entrees') === selectedCategoryFilter;
    const matchesDietary =
      selectedDietaryFilter === 'All' || (d.dietaryTags || []).includes(selectedDietaryFilter);
    const matchesSpice =
      minSpiceFilter === null || (d.spiceLevel || 0) >= minSpiceFilter;
    const matchesSearch =
      !normalizedSearchQuery ||
      d.name.toLowerCase().includes(normalizedSearchQuery) ||
      (d.ingredients || []).some((ing) => ing.toLowerCase().includes(normalizedSearchQuery));
    return matchesCategory && matchesDietary && matchesSpice && matchesSearch;
  });

  const existingDishIdSet = new Set(dishes.map((d) => d.id));
  const validSelectedDishIds = selectedDishIds.filter((id) => existingDishIdSet.has(id));
  const selectedDishIdSet = new Set(validSelectedDishIds);
  const isSelectionMode = isBulkTagMode || validSelectedDishIds.length > 0;
  const allVisibleSelected =
    visibleDishes.length > 0 && visibleDishes.every((d) => selectedDishIdSet.has(d.id));

  const sortedVisibleDishes = [...visibleDishes].sort((a, b) => {
    if (sortBy === 'price-asc' || sortBy === 'price-desc') {
      const priceA = parsePriceValue(a.price);
      const priceB = parsePriceValue(b.price);
      if (priceA === null && priceB === null) return 0;
      if (priceA === null) return 1;
      if (priceB === null) return -1;
      return sortBy === 'price-asc' ? priceA - priceB : priceB - priceA;
    }
    if (sortBy === 'name-asc') {
      return a.name.localeCompare(b.name, lang === 'zh' ? 'zh-Hans-CN' : 'en', {
        sensitivity: 'base',
      });
    }
    if (sortBy === 'calories-asc' || sortBy === 'calories-desc') {
      const calA = a.nutrition?.calories ?? null;
      const calB = b.nutrition?.calories ?? null;
      if (calA === null && calB === null) return 0;
      if (calA === null) return 1;
      if (calB === null) return -1;
      return sortBy === 'calories-asc' ? calA - calB : calB - calA;
    }
    return 0;
  });

  const groupedSections = availableCategories
    .map((category) => ({
      category,
      items: sortedVisibleDishes.filter((d) => (d.category || 'Entrees') === category),
    }))
    .filter((section) => section.items.length > 0);
  const filteredDriveFiles = driveFiles.filter((file) => {
    if (driveTypeFilter === 'sheets') {
      return file.mimeType === 'application/vnd.google-apps.spreadsheet';
    }
    if (driveTypeFilter === 'docs') {
      return file.mimeType !== 'application/vnd.google-apps.spreadsheet';
    }
    return true;
  });

  return (
    <div className="min-h-screen bg-zinc-50 font-sans text-zinc-900">
      <Header
        lang={lang}
        onLangChange={handleLanguageChange}
        driveUser={driveUser}
        isDriveConnected={Boolean(driveToken)}
        isConnectingDrive={isConnectingDrive}
        onConnectDrive={handleConnectDrive}
        onDisconnectDrive={handleDisconnectDrive}
      />

      <main className="max-w-7xl mx-auto px-6 py-10">
        {(error || statusNotice) && (
          <div className="mb-8 space-y-3">
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-900 px-4 py-3 rounded-xl flex items-center justify-between gap-4 text-sm">
                <div className="flex items-center gap-2.5">
                  <AlertCircle size={18} className="text-red-600 shrink-0" />
                  <span>{error}</span>
                </div>
                <button
                  onClick={() => setError(null)}
                  className="text-red-600 hover:text-red-900 p-1 rounded-lg"
                  aria-label={t.dismissErrorAria}
                >
                  <X size={16} />
                </button>
              </div>
            )}
            {statusNotice && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-xl flex items-center justify-between gap-4 text-sm">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
                  <span>{statusNotice}</span>
                  {exportedSheetUrl && (
                    <a
                      href={exportedSheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold underline underline-offset-2 text-emerald-800 hover:text-emerald-950 ml-1"
                    >
                      {t.openGoogleSheetLink} <ExternalLink size={12} />
                    </a>
                  )}
                  {driveFolderUrl && (
                    <a
                      href={driveFolderUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold underline underline-offset-2 text-emerald-800 hover:text-emerald-950 ml-1"
                    >
                      {t.openDriveFolderLink} <ExternalLink size={12} />
                    </a>
                  )}
                </div>
                <button
                  onClick={() => setStatusNotice(null)}
                  className="text-emerald-700 hover:text-emerald-950 p-1 rounded-lg"
                  aria-label={t.dismissNoticeAria}
                >
                  <X size={16} />
                </button>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          {/* Sidebar Controls */}
          <div className="lg:col-span-4 space-y-8">
            <section className="bg-white rounded-2xl p-6 shadow-sm border border-zinc-200">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <Upload size={18} className="text-zinc-500" />
                  <h2 className="font-semibold text-sm uppercase tracking-wider text-zinc-500">
                    {t.uploadSectionTitle}
                  </h2>
                </div>
                <button
                  onClick={openDriveMenuPicker}
                  disabled={isConnectingDrive}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-700 hover:text-zinc-900 bg-zinc-100 hover:bg-zinc-200/70 px-3 py-1.5 rounded-lg transition-colors"
                >
                  <FolderOpen size={14} />
                  {t.driveSheetsBtn}
                </button>
              </div>

              <textarea
                value={menuText}
                onChange={(e) => setMenuText(e.target.value)}
                placeholder={t.menuPlaceholder}
                className="w-full h-48 p-4 bg-zinc-50 border border-zinc-200 rounded-xl text-sm focus:ring-2 focus:ring-zinc-900 focus:border-transparent transition-all resize-none"
              />
              <button
                onClick={parseMenu}
                disabled={isParsing || !menuText.trim()}
                className="w-full mt-4 bg-zinc-900 text-white py-3 rounded-xl font-medium flex items-center justify-center gap-2 hover:bg-zinc-800 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                {isParsing ? <Loader2 className="animate-spin" size={18} /> : <ChevronRight size={18} />}
                {t.parseMenuBtn}
              </button>
            </section>

            <section className="bg-white rounded-2xl p-6 shadow-sm border border-zinc-200">
              <div className="flex items-center gap-2 mb-6">
                <Settings2 size={18} className="text-zinc-500" />
                <h2 className="font-semibold text-sm uppercase tracking-wider text-zinc-500">
                  {t.studioSettingsTitle}
                </h2>
              </div>

              <div className="space-y-6">
                <div>
                  <label className="text-xs font-bold text-zinc-400 uppercase mb-3 block">
                    {t.photographyStyleLabel}
                  </label>
                  <div className="grid grid-cols-1 gap-2">
                    {(['Rustic/Dark', 'Bright/Modern', 'Social Media'] as PhotoStyle[]).map((style) => (
                      <button
                        key={style}
                        onClick={() => setSelectedStyle(style)}
                        className={`px-4 py-3 rounded-xl text-sm font-medium text-left transition-all border ${
                          selectedStyle === style
                            ? 'bg-zinc-900 text-white border-zinc-900 shadow-md'
                            : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400'
                        }`}
                      >
                        {getStyleLabel(style, lang)}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-zinc-400 uppercase mb-3 block">
                    {t.outputResolutionLabel}
                  </label>
                  <div className="flex gap-2">
                    {(['1K', '2K', '4K'] as ImageSize[]).map((size) => (
                      <button
                        key={size}
                        onClick={() => setSelectedSize(size)}
                        className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all border ${
                          selectedSize === size
                            ? 'bg-zinc-900 text-white border-zinc-900'
                            : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400'
                        }`}
                      >
                        {size}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-zinc-400 uppercase mb-3 block">
                    {t.cardViewLabel}
                  </label>
                  <DishCardViewSwitcher
                    value={dishCardView}
                    onChange={setDishCardView}
                    lang={lang}
                    variant="sidebar"
                  />
                </div>
              </div>
            </section>

            <WatermarkControls
              lang={lang}
              settings={watermarkSettings}
              onChange={setWatermarkSettings}
            />
          </div>

          {/* Main Content Area */}
          <div className="lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
              <div className="flex items-center gap-3">
                <LayoutGrid size={20} className="text-zinc-400" />
                <h2 className="text-xl font-semibold">{t.photoGalleryTitle}</h2>
                {dishes.length > 0 && (
                  <span className="bg-zinc-100 text-zinc-500 text-xs font-bold px-2 py-1 rounded-md">
                    {t.itemsCount(dishes.length)}
                  </span>
                )}
              </div>

              {dishes.length > 0 && (
                <div className="flex flex-wrap items-center gap-3">
                  <DishCardViewSwitcher
                    value={dishCardView}
                    onChange={setDishCardView}
                    lang={lang}
                    variant="toolbar"
                  />

                  <button
                    onClick={() => setIsQrModalOpen(true)}
                    className="text-xs font-bold text-zinc-900 bg-zinc-100 hover:bg-zinc-200 border border-zinc-200 px-3.5 py-2 rounded-full flex items-center gap-2 transition-all"
                  >
                    <QrCode size={14} />
                    {t.menuQrCodeBtn}
                  </button>

                  <button
                    onClick={() => setIsPdfModalOpen(true)}
                    className="text-xs font-bold text-amber-950 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-3.5 py-2 rounded-full flex items-center gap-2 transition-all"
                  >
                    <BookOpen size={14} />
                    {t.exportPdfBtn}
                  </button>

                  <button
                    onClick={handleExportToGoogleSheet}
                    disabled={isExportingSheet || isConnectingDrive}
                    className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 px-3.5 py-2 rounded-full flex items-center gap-2 transition-all disabled:opacity-50"
                  >
                    {isExportingSheet ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <FileSpreadsheet size={14} />
                    )}
                    {t.exportToSheetsBtn}
                  </button>

                  {generatedCount > 0 && (
                    <button
                      onClick={saveAllToDrive}
                      disabled={isSavingAllToDrive || isConnectingDrive}
                      className="text-xs font-bold text-zinc-700 bg-white border border-zinc-200 hover:border-zinc-400 px-3.5 py-2 rounded-full flex items-center gap-2 transition-all disabled:opacity-50"
                    >
                      {isSavingAllToDrive ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <CloudUpload size={14} />
                      )}
                      {t.saveAllToDriveBtn}
                    </button>
                  )}

                  <button
                    onClick={() =>
                      void suggestPairingForDishes(
                        dishes.some((d) => !d.pairing)
                          ? dishes.filter((d) => !d.pairing)
                          : dishes
                      )
                    }
                    disabled={dishes.some((d) => d.isSuggestingPairing)}
                    className="text-xs font-bold text-rose-900 bg-rose-50 border border-rose-200 hover:bg-rose-100 px-3.5 py-2 rounded-full flex items-center gap-2 transition-all disabled:opacity-50"
                  >
                    {dishes.some((d) => d.isSuggestingPairing) ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Wine size={14} />
                    )}
                    {t.suggestAllPairingsBtn}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (isSelectionMode) {
                        closeBulkTagging();
                      } else {
                        setIsBulkTagMode(true);
                      }
                    }}
                    aria-pressed={isSelectionMode}
                    className={`text-xs font-bold px-3.5 py-2 rounded-full flex items-center gap-2 border transition-all ${
                      isSelectionMode
                        ? 'bg-zinc-900 text-white border-zinc-900 shadow-xs'
                        : 'text-zinc-700 bg-white border-zinc-200 hover:border-zinc-400'
                    }`}
                  >
                    <CheckSquare size={14} />
                    <span>{t.bulkTagBtn}</span>
                    {validSelectedDishIds.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-white/20 text-[10px] font-bold leading-none">
                        {validSelectedDishIds.length}
                      </span>
                    )}
                  </button>

                  <button
                    onClick={generateAll}
                    className="text-sm font-bold text-zinc-900 hover:text-zinc-600 flex items-center gap-2 transition-colors"
                  >
                    <Camera size={16} />
                    {t.shootAllDishesBtn}
                  </button>
                </div>
              )}
            </div>

            {dishes.length > 0 && (
              <div className="mb-5 flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
                  />
                  <input
                    type="text"
                    value={dishSearchQuery}
                    onChange={(e) => setDishSearchQuery(e.target.value)}
                    placeholder={t.dishSearchPlaceholder}
                    aria-label={t.dishSearchAria}
                    className="w-full pl-10 pr-36 py-2.5 text-sm bg-white border border-zinc-200 rounded-xl shadow-2xs focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:border-transparent transition-all"
                  />
                  {dishSearchQuery && (
                    <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-zinc-500 bg-zinc-100 px-2 py-0.5 rounded-full">
                        {t.searchMatchCount(visibleDishes.length, dishes.length)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDishSearchQuery('')}
                        aria-label={t.clearDishSearchAria}
                        className="p-1 text-zinc-400 hover:text-zinc-800 hover:bg-zinc-100 rounded-full transition-colors"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  )}
                </div>

                <div className="relative shrink-0">
                  <ArrowUpDown
                    size={14}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
                  />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as DishSortOption)}
                    aria-label={t.sortByAria}
                    className="w-full sm:w-auto pl-9 pr-8 py-2.5 text-sm font-medium text-zinc-700 bg-white border border-zinc-200 rounded-xl shadow-2xs hover:border-zinc-300 focus:outline-none focus:ring-2 focus:ring-zinc-900 focus:border-transparent transition-all cursor-pointer"
                  >
                    <option value="default">{t.sortOptions.default}</option>
                    <option value="price-asc">{t.sortOptions['price-asc']}</option>
                    <option value="price-desc">{t.sortOptions['price-desc']}</option>
                    <option value="name-asc">{t.sortOptions['name-asc']}</option>
                    <option value="calories-asc">{t.sortOptions['calories-asc']}</option>
                    <option value="calories-desc">{t.sortOptions['calories-desc']}</option>
                  </select>
                </div>
              </div>
            )}

            {(availableCategories.length > 0 || availableDietaryTags.length > 0) && (
              <div className="space-y-2.5 mb-6">
                {availableCategories.length > 1 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mr-1">
                      {t.sectionsFilterLabel}
                    </span>
                    <button
                      onClick={() => setSelectedCategoryFilter('All')}
                      className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                        selectedCategoryFilter === 'All'
                          ? 'bg-zinc-900 text-white border-zinc-900'
                          : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400'
                      }`}
                    >
                      {t.allSections(dishes.length)}
                    </button>
                    {availableCategories.map((cat) => {
                      const count = dishes.filter(d => (d.category || 'Entrees') === cat).length;
                      const isActive = selectedCategoryFilter === cat;
                      return (
                        <button
                          key={cat}
                          onClick={() => setSelectedCategoryFilter(isActive ? 'All' : cat)}
                          className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                            isActive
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

                {availableDietaryTags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mr-1">
                      {t.dietaryFilterLabel}
                    </span>
                    <button
                      onClick={() => setSelectedDietaryFilter('All')}
                      className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                        selectedDietaryFilter === 'All'
                          ? 'bg-zinc-900 text-white border-zinc-900'
                          : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400'
                      }`}
                    >
                      {t.allDietary(dishes.length)}
                    </button>
                    {availableDietaryTags.map((tag) => {
                      const count = dishes.filter(d => (d.dietaryTags || []).includes(tag)).length;
                      const isActive = selectedDietaryFilter === tag;
                      return (
                        <button
                          key={tag}
                          onClick={() => setSelectedDietaryFilter(isActive ? 'All' : tag)}
                          className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                            isActive
                              ? 'bg-zinc-900 text-white border-zinc-900'
                              : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400'
                          }`}
                        >
                          {getDietaryTagLabel(tag, lang)} ({count})
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mr-0.5">
                    {t.spiceLevelLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMinSpiceFilter(null)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                      minSpiceFilter === null
                        ? 'bg-zinc-900 text-white border-zinc-900'
                        : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400'
                    }`}
                  >
                    {t.spiceFilterAll}
                  </button>
                  <div className="inline-flex items-center gap-2.5 bg-white border border-zinc-200 rounded-full px-3.5 py-1 shadow-2xs">
                    <div className="inline-flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setMinSpiceFilter(n)}
                          title={t.spiceLevelTooltip(n)}
                          aria-label={t.spiceLevelTooltip(n)}
                          className="p-0.5 hover:scale-110 transition-transform focus:outline-none"
                        >
                          <ChiliPepperIcon
                            filled={minSpiceFilter !== null ? n <= minSpiceFilter : n === 1}
                            size={13}
                          />
                        </button>
                      ))}
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={5}
                      step={1}
                      value={minSpiceFilter ?? 1}
                      onChange={(e) => setMinSpiceFilter(Number(e.target.value))}
                      aria-label={t.spiceFilterRangeAria}
                      className="w-28 accent-red-600 cursor-pointer h-1.5"
                    />
                    <span
                      className={`text-xs font-bold min-w-[3.2rem] text-right ${
                        minSpiceFilter !== null ? 'text-red-700' : 'text-zinc-400'
                      }`}
                    >
                      {minSpiceFilter !== null
                        ? t.spiceFilterExactValue(minSpiceFilter)
                        : '1–5'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {dishes.length > 0 && (
              <MenuNutritionChart
                dishes={dishes}
                lang={lang}
                onEstimateMissing={(missingItems) => {
                  const missingIds = new Set(missingItems.map((m) => m.id));
                  void estimateNutritionForDishes(
                    dishes.filter((d) => missingIds.has(d.id))
                  );
                }}
              />
            )}

            <AnimatePresence>
              {dishes.length > 0 && isSelectionMode && (
                <BulkTaggingToolbar
                  lang={lang}
                  selectedCount={validSelectedDishIds.length}
                  visibleCount={visibleDishes.length}
                  allVisibleSelected={allVisibleSelected}
                  dietaryOptions={BULK_DIETARY_OPTIONS}
                  allergenOptions={CORE_ALLERGENS}
                  onSelectAllVisible={() =>
                    selectAllVisibleDishes(visibleDishes.map((d) => d.id))
                  }
                  onClearSelection={clearDishSelection}
                  onClose={closeBulkTagging}
                  onApply={applyBulkTags}
                />
              )}
            </AnimatePresence>

            <MotionConfig reducedMotion="user">
              <LayoutGroup id="studio-dish-gallery">
                {dishes.length === 0 ? (
                  <div className="h-[600px] border-2 border-dashed border-zinc-200 rounded-3xl flex flex-col items-center justify-center text-center p-12 bg-white/50">
                    <div className="w-20 h-20 bg-zinc-100 rounded-full flex items-center justify-center text-zinc-300 mb-6">
                      <ImageIcon size={40} />
                    </div>
                    <h3 className="text-lg font-medium text-zinc-900 mb-2">{t.noDishesTitle}</h3>
                    <p className="text-zinc-500 text-sm max-w-xs leading-relaxed">
                      {t.noDishesBody}
                    </p>
                  </div>
                ) : sortedVisibleDishes.length === 0 ? (
                  <motion.div
                    key="empty-filter-state"
                    layout
                    initial={{ opacity: 0, scale: 0.97, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.97, y: -6 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className="py-16 border border-dashed border-zinc-200 rounded-2xl text-center bg-white/60"
                  >
                    <p className="text-sm text-zinc-500">{t.noFilteredMatches}</p>
                    <button
                      onClick={() => {
                        setSelectedCategoryFilter('All');
                        setSelectedDietaryFilter('All');
                        setMinSpiceFilter(null);
                        setDishSearchQuery('');
                        setSortBy('default');
                      }}
                      className="mt-3 text-xs font-semibold text-zinc-900 underline underline-offset-2"
                    >
                      {t.clearFilters}
                    </button>
                  </motion.div>
                ) : sortBy === 'default' ? (
                  <motion.div layout className="space-y-10">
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
                        >
                          <motion.div
                            layout="position"
                            className="flex items-center justify-between border-b border-zinc-200 pb-2.5 mb-5"
                          >
                            <div className="flex items-center gap-2.5">
                              <h3 className="text-sm font-bold uppercase tracking-widest text-zinc-900">
                                {getCategoryLabel(section.category, lang)}
                              </h3>
                              <span className="bg-zinc-200/70 text-zinc-600 text-[11px] font-bold px-2 py-0.5 rounded-full">
                                {section.items.length}
                              </span>
                            </div>
                          </motion.div>

                          <motion.div
                            layout
                            transition={{
                              layout: { type: 'spring', stiffness: 350, damping: 30, mass: 0.85 },
                            }}
                            className={
                              dishCardView === 'compact'
                                ? 'space-y-3'
                                : dishCardView === 'minimalist'
                                  ? 'grid grid-cols-1 md:grid-cols-2 gap-8'
                                  : 'grid grid-cols-1 md:grid-cols-2 gap-6'
                            }
                          >
                            <AnimatePresence mode="popLayout" initial={false}>
                              {section.items.map((dish) => (
                          <DishCardItem
                            key={dish.id}
                            dish={dish}
                            viewMode={dishCardView}
                            lang={lang}
                            watermarkSettings={watermarkSettings}
                            editingPriceId={editingPriceId}
                            priceDraft={priceDraft}
                            editingIngredientsDishId={editingIngredientsDishId}
                            editingTagsDishId={editingTagsDishId}
                            editingAllergensDishId={editingAllergensDishId}
                            coreCategories={CORE_CATEGORIES}
                            coreDietaryTags={CORE_DIETARY_TAGS}
                            coreAllergens={CORE_ALLERGENS}
                            onStartEditPrice={(d) => startEditingPrice(d as Dish)}
                            onSavePrice={savePrice}
                            onCancelEditPrice={() => setEditingPriceId(null)}
                            onPriceDraftChange={setPriceDraft}
                            onUpdateCategory={updateDishCategory}
                            onToggleEditIngredients={(dishId) =>
                              setEditingIngredientsDishId(
                                editingIngredientsDishId === dishId ? null : dishId
                              )
                            }
                            onUpdateIngredients={updateDishIngredients}
                            onToggleEditTags={(dishId) =>
                              setEditingTagsDishId(
                                editingTagsDishId === dishId ? null : dishId
                              )
                            }
                            onToggleDietaryTag={toggleDietaryTag}
                            onToggleEditAllergens={(dishId) =>
                              setEditingAllergensDishId(
                                editingAllergensDishId === dishId ? null : dishId
                              )
                            }
                            onToggleAllergen={toggleAllergen}
                            onUpdateSpiceLevel={updateDishSpiceLevel}
                            onEstimateNutrition={(d) =>
                              void estimateNutritionForDishes([d as Dish])
                            }
                            onSuggestPairing={(d) =>
                              void suggestPairingForDishes([d as Dish])
                            }
                            onGenerateImage={(dishId) => void generateImage(dishId)}
                            onDownloadImage={(url, fileName) =>
                              void handleDownloadDishImage(url, fileName)
                            }
                            onSaveToDrive={(dishId) => void saveDishToDrive(dishId)}
                            onOpenCompare={(d) => openCompareModal(d as Dish)}
                            onOpenPreview={(dishId) => setPreviewDishId(dishId)}
                            isSelected={selectedDishIdSet.has(dish.id)}
                            isSelectionMode={isSelectionMode}
                            onToggleSelect={toggleSelectDish}
                          />
                        ))}
                            </AnimatePresence>
                          </motion.div>
                        </motion.section>
                      ))}
                    </AnimatePresence>
                  </motion.div>
                ) : (
                  <motion.div
                    layout
                    transition={{
                      layout: { type: 'spring', stiffness: 350, damping: 30, mass: 0.85 },
                    }}
                    className={
                      dishCardView === 'compact'
                        ? 'space-y-3'
                        : dishCardView === 'minimalist'
                          ? 'grid grid-cols-1 md:grid-cols-2 gap-8'
                          : 'grid grid-cols-1 md:grid-cols-2 gap-6'
                    }
                  >
                    <AnimatePresence mode="popLayout" initial={false}>
                      {sortedVisibleDishes.map((dish) => (
                    <DishCardItem
                      key={dish.id}
                      dish={dish}
                      viewMode={dishCardView}
                      lang={lang}
                      watermarkSettings={watermarkSettings}
                      editingPriceId={editingPriceId}
                      priceDraft={priceDraft}
                      editingIngredientsDishId={editingIngredientsDishId}
                      editingTagsDishId={editingTagsDishId}
                      editingAllergensDishId={editingAllergensDishId}
                      coreCategories={CORE_CATEGORIES}
                      coreDietaryTags={CORE_DIETARY_TAGS}
                      coreAllergens={CORE_ALLERGENS}
                      onStartEditPrice={(d) => startEditingPrice(d as Dish)}
                      onSavePrice={savePrice}
                      onCancelEditPrice={() => setEditingPriceId(null)}
                      onPriceDraftChange={setPriceDraft}
                      onUpdateCategory={updateDishCategory}
                      onToggleEditIngredients={(dishId) =>
                        setEditingIngredientsDishId(
                          editingIngredientsDishId === dishId ? null : dishId
                        )
                      }
                      onUpdateIngredients={updateDishIngredients}
                      onToggleEditTags={(dishId) =>
                        setEditingTagsDishId(
                          editingTagsDishId === dishId ? null : dishId
                        )
                      }
                      onToggleDietaryTag={toggleDietaryTag}
                      onToggleEditAllergens={(dishId) =>
                        setEditingAllergensDishId(
                          editingAllergensDishId === dishId ? null : dishId
                        )
                      }
                      onToggleAllergen={toggleAllergen}
                      onUpdateSpiceLevel={updateDishSpiceLevel}
                      onEstimateNutrition={(d) =>
                        void estimateNutritionForDishes([d as Dish])
                      }
                      onSuggestPairing={(d) =>
                        void suggestPairingForDishes([d as Dish])
                      }
                      onGenerateImage={(dishId) => void generateImage(dishId)}
                      onDownloadImage={(url, fileName) =>
                        void handleDownloadDishImage(url, fileName)
                      }
                      onSaveToDrive={(dishId) => void saveDishToDrive(dishId)}
                      onOpenCompare={(d) => openCompareModal(d as Dish)}
                      onOpenPreview={(dishId) => setPreviewDishId(dishId)}
                      isSelected={selectedDishIdSet.has(dish.id)}
                      isSelectionMode={isSelectionMode}
                      onToggleSelect={toggleSelectDish}
                    />
                  ))}
                    </AnimatePresence>
                  </motion.div>
                )}
              </LayoutGroup>
            </MotionConfig>
          </div>
        </div>
      </main>

      {/* Google Drive File Picker Modal */}
      <AnimatePresence>
        {isDrivePickerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setIsDrivePickerOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="bg-white rounded-2xl border border-zinc-200 shadow-2xl w-full max-w-lg overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <FolderOpen size={18} className="text-zinc-700" />
                  <h3 className="font-semibold text-zinc-900">{t.drivePickerTitle}</h3>
                </div>
                <button
                  onClick={() => setIsDrivePickerOpen(false)}
                  className="p-1.5 text-zinc-400 hover:text-zinc-700 rounded-lg"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-6 space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (driveToken) fetchDriveFiles(driveToken, driveSearch);
                  }}
                  className="flex gap-2"
                >
                  <div className="relative flex-1">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                    <input
                      type="text"
                      value={driveSearch}
                      onChange={(e) => setDriveSearch(e.target.value)}
                      placeholder={t.driveSearchPlaceholder}
                      className="w-full pl-9 pr-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-zinc-900 text-white text-xs font-semibold rounded-xl hover:bg-zinc-800 transition-colors"
                  >
                    {t.searchBtn}
                  </button>
                </form>

                <div className="flex items-center gap-2">
                  {([
                    { id: 'all', label: t.filterAllFiles },
                    { id: 'sheets', label: t.filterGoogleSheets },
                    { id: 'docs', label: t.filterDocsText },
                  ] as const).map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setDriveTypeFilter(tab.id)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                        driveTypeFilter === tab.id
                          ? 'bg-zinc-900 text-white'
                          : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="max-h-72 overflow-y-auto divide-y divide-zinc-100 border border-zinc-200 rounded-xl">
                  {isLoadingDriveFiles ? (
                    <div className="py-12 flex flex-col items-center justify-center gap-2 text-zinc-500 text-sm">
                      <Loader2 size={22} className="animate-spin text-zinc-900" />
                      <span>{t.loadingDriveFiles}</span>
                    </div>
                  ) : filteredDriveFiles.length === 0 ? (
                    <div className="py-12 px-6 text-center text-sm text-zinc-500">
                      {t.noDriveFiles}
                    </div>
                  ) : (
                    filteredDriveFiles.map((file) => {
                      const isSheet = file.mimeType === 'application/vnd.google-apps.spreadsheet';
                      return (
                        <button
                          key={file.id}
                          onClick={() => handleImportDriveFile(file)}
                          disabled={isImportingFileId === file.id}
                          className="w-full px-4 py-3 text-left hover:bg-zinc-50 flex items-center justify-between gap-3 transition-colors disabled:opacity-60"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {isSheet ? (
                              <FileSpreadsheet size={18} className="text-emerald-600 shrink-0" />
                            ) : (
                              <FileText size={18} className="text-zinc-400 shrink-0" />
                            )}
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-zinc-900 truncate">{file.name}</p>
                              <p className="text-[11px] text-zinc-400">
                                {getFileTypeLabel(file.mimeType, lang)}
                                {file.modifiedTime
                                  ? ` • ${t.updatedPrefix} ${new Date(file.modifiedTime).toLocaleDateString()}`
                                  : ''}
                              </p>
                            </div>
                          </div>
                          {isImportingFileId === file.id ? (
                            <Loader2 size={16} className="animate-spin text-zinc-700 shrink-0" />
                          ) : (
                            <span className="text-xs font-semibold text-zinc-600 shrink-0">{t.importBtn}</span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lightbox Preview Modal */}
      <AnimatePresence>
        {previewDish && previewDish.imageUrl && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setPreviewDishId(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl overflow-hidden max-w-2xl w-full shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="relative bg-zinc-900 aspect-square max-h-[65vh] w-full flex items-center justify-center overflow-hidden">
                <img
                  src={previewDish.imageUrl}
                  alt={previewDish.name}
                  className="w-full h-full object-contain"
                />
                <WatermarkOverlayPreview settings={watermarkSettings} />
                <button
                  onClick={() => setPreviewDishId(null)}
                  className="absolute top-4 right-4 z-20 p-2 bg-black/60 hover:bg-black/80 text-white rounded-full transition-colors"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="p-6 space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    {previewDish.category && (
                      <span className="inline-block text-[10px] font-bold uppercase tracking-widest text-zinc-500 bg-zinc-100 border border-zinc-200 px-2.5 py-0.5 rounded-full mb-2">
                        {getCategoryLabel(previewDish.category, lang)}
                      </span>
                    )}
                    <h3 className="text-xl font-bold text-zinc-900">{previewDish.name}</h3>
                    <p className="text-sm text-zinc-500 mt-1 italic">{previewDish.description}</p>
                    <div className="mt-3 pt-3 border-t border-zinc-100">
                      <IngredientEditor
                        ingredients={previewDish.ingredients}
                        isEditing={editingIngredientsDishId === previewDish.id}
                        onToggleEdit={() =>
                          setEditingIngredientsDishId(
                            editingIngredientsDishId === previewDish.id ? null : previewDish.id
                          )
                        }
                        onChange={(nextIngredients) =>
                          updateDishIngredients(previewDish.id, nextIngredients)
                        }
                        lang={lang}
                      />
                    </div>
                    {previewDish.dietaryTags && previewDish.dietaryTags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-3">
                        {previewDish.dietaryTags.map((tag) => (
                          <DietaryBadge key={tag} tag={tag} lang={lang} />
                        ))}
                      </div>
                    )}
                    {previewDish.allergens && previewDish.allergens.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 mr-0.5">
                          {t.allergensLabel}:
                        </span>
                        {previewDish.allergens.map((allergen) => (
                          <AllergenBadge key={allergen} allergen={allergen} lang={lang} />
                        ))}
                      </div>
                    )}
                    {previewDish.spiceLevel && previewDish.spiceLevel >= 1 && (
                      <div className="mt-2.5">
                        <SpiceLevelIndicator spiceLevel={previewDish.spiceLevel} lang={lang} />
                      </div>
                    )}
                    {previewDish.nutrition && (
                      <div className="mt-3">
                        <NutritionBadges nutrition={previewDish.nutrition} lang={lang} />
                      </div>
                    )}
                    {previewDish.isSuggestingPairing ? (
                      <div className="mt-3 flex items-center gap-2 rounded-xl bg-rose-50/55 border border-rose-200/70 px-3 py-2 text-xs text-rose-800">
                        <Loader2 size={13} className="animate-spin shrink-0" />
                        <span>{t.suggestingPairing}</span>
                      </div>
                    ) : previewDish.pairing ? (
                      <div className="mt-3">
                        <BeveragePairingCard
                          pairing={previewDish.pairing}
                          lang={lang}
                          onRefresh={() => void suggestPairingForDishes([previewDish])}
                        />
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void suggestPairingForDishes([previewDish])}
                        className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-rose-800 hover:text-rose-950 bg-rose-50 hover:bg-rose-100/80 border border-rose-200/80 px-3 py-1.5 rounded-full transition-colors"
                      >
                        <Wine size={13} />
                        <span>{t.suggestPairingBtn}</span>
                      </button>
                    )}
                  </div>
                  {previewDish.price && (
                    <span className="bg-zinc-900 text-white text-sm font-bold px-3.5 py-1 rounded-full shrink-0">
                      {previewDish.price}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-100">
                  <button
                    onClick={() => {
                      setPreviewDishId(null);
                      openCompareModal(previewDish);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border border-zinc-200 hover:bg-zinc-50 text-zinc-700"
                  >
                    <Columns2 size={14} />
                    {t.compareStylesBtn}
                  </button>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      onClick={() =>
                        void handleDownloadDishImage(
                          previewDish.imageUrl!,
                          `${previewDish.name.replace(/[/\\?%*:|"<>]/g, '-')}.png`
                        )
                      }
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border border-zinc-200 hover:bg-zinc-50 text-zinc-700"
                    >
                      <Download size={14} />
                      {t.downloadPngTitle}
                    </button>
                    {previewDish.driveFileUrl ? (
                      <>
                        <a
                          href={previewDish.driveFileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          <ExternalLink size={14} />
                          {t.viewInDriveBtn}
                        </a>
                        {previewDish.savedWatermarkKey !== watermarkSignature && (
                          <button
                            onClick={() => saveDishToDrive(previewDish.id)}
                            disabled={previewDish.isSavingToDrive}
                            title={t.watermark.reuploadWithWatermarkTitle}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-zinc-900 hover:bg-zinc-800 text-white disabled:opacity-50"
                          >
                            {previewDish.isSavingToDrive ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <CloudUpload size={14} />
                            )}
                          </button>
                        )}
                      </>
                    ) : (
                      <button
                        onClick={() => saveDishToDrive(previewDish.id)}
                        disabled={previewDish.isSavingToDrive}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-zinc-900 hover:bg-zinc-800 text-white disabled:opacity-50"
                      >
                        {previewDish.isSavingToDrive ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <CloudUpload size={14} />
                        )}
                        {t.saveToDriveBtn}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Side-by-Side Photography Style Comparison Modal */}
      <AnimatePresence>
        {compareDish && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
            onClick={() => setCompareDishId(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="bg-white rounded-3xl overflow-hidden max-w-5xl w-full shadow-2xl border border-zinc-200 my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-4 bg-zinc-50/70">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Columns2 size={18} className="text-zinc-700 shrink-0" />
                    <h3 className="text-lg font-bold text-zinc-900 truncate">{compareDish.name}</h3>
                    {compareDish.price && (
                      <span className="bg-zinc-900 text-white text-xs font-bold px-2.5 py-0.5 rounded-full">
                        {compareDish.price}
                      </span>
                    )}
                    {compareDish.category && (
                      <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 bg-zinc-200/70 px-2 py-0.5 rounded-full">
                        {getCategoryLabel(compareDish.category, lang)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-500 mt-1 line-clamp-1 italic">
                    {compareDish.description}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  {(!compareDish.shotsByStyle?.[compareLeftStyle]?.imageUrl ||
                    !compareDish.shotsByStyle?.[compareRightStyle]?.imageUrl) && (
                    <button
                      type="button"
                      onClick={() => void shootComparisonPair(compareDish.id)}
                      disabled={
                        Boolean(compareDish.generatingStyles?.[compareLeftStyle]) ||
                        Boolean(compareDish.generatingStyles?.[compareRightStyle])
                      }
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold bg-zinc-900 hover:bg-zinc-800 text-white transition-colors disabled:opacity-50"
                    >
                      {compareDish.generatingStyles?.[compareLeftStyle] ||
                      compareDish.generatingStyles?.[compareRightStyle] ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <Camera size={14} />
                      )}
                      {t.shootMissingStylesBtn}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setCompareDishId(null)}
                    aria-label={t.closeComparisonAria}
                    className="p-2 text-zinc-400 hover:text-zinc-800 hover:bg-zinc-200/60 rounded-full transition-colors"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                {([
                  {
                    sideLabel: t.stylePaneLabel('A'),
                    style: compareLeftStyle,
                    setStyle: setCompareLeftStyle,
                  },
                  {
                    sideLabel: t.stylePaneLabel('B'),
                    style: compareRightStyle,
                    setStyle: setCompareRightStyle,
                  },
                ] as const).map((pane) => {
                  const shot = compareDish.shotsByStyle?.[pane.style];
                  const isGeneratingPane = Boolean(compareDish.generatingStyles?.[pane.style]);
                  const isSavingPane = Boolean(compareDish.savingStylesToDrive?.[pane.style]);
                  const isPrimary =
                    Boolean(shot?.imageUrl) &&
                    (compareDish.activeStyle || selectedStyle) === pane.style &&
                    compareDish.imageUrl === shot?.imageUrl;
                  const localizedStyle = getStyleLabel(pane.style, lang);

                  return (
                    <div
                      key={pane.sideLabel}
                      className="bg-zinc-50 rounded-2xl border border-zinc-200 overflow-hidden flex flex-col"
                    >
                      <div className="px-4 py-3 bg-white border-b border-zinc-200 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                          {pane.sideLabel}
                        </span>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {ALL_PHOTO_STYLES.map((styleOption) => {
                            const hasShot = Boolean(compareDish.shotsByStyle?.[styleOption]?.imageUrl);
                            const isSelected = pane.style === styleOption;
                            return (
                              <button
                                key={styleOption}
                                type="button"
                                onClick={() => pane.setStyle(styleOption)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                                  isSelected
                                    ? 'bg-zinc-900 text-white border-zinc-900'
                                    : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400'
                                }`}
                              >
                                {hasShot && (
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      isSelected ? 'bg-emerald-400' : 'bg-emerald-500'
                                    }`}
                                  />
                                )}
                                <span>{getStyleLabel(styleOption, lang)}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="aspect-square relative bg-zinc-100 overflow-hidden">
                        {isGeneratingPane ? (
                          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center bg-zinc-100">
                            <Loader2 className="animate-spin text-zinc-900" size={32} />
                            <p className="text-xs font-bold text-zinc-700 uppercase tracking-widest">
                              {t.capturingStyle(localizedStyle)}
                            </p>
                          </div>
                        ) : shot?.imageUrl ? (
                          <>
                            <img
                              src={shot.imageUrl}
                              alt={`${compareDish.name} — ${localizedStyle}`}
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                            <WatermarkOverlayPreview settings={watermarkSettings} compact />
                          </>
                        ) : (
                          <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center">
                            <ImageIcon className="text-zinc-300 mb-3" size={34} />
                            <p className="text-xs text-zinc-500 mb-4 max-w-[220px]">
                              {t.noStyleShotYet(localizedStyle)}
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                void generateImage(
                                  compareDish.id,
                                  pane.style,
                                  !compareDish.imageUrl
                                )
                              }
                              className="text-xs font-bold bg-zinc-900 text-white px-5 py-2.5 rounded-full hover:bg-zinc-800 transition-all shadow-md"
                            >
                              {t.generateStyleBtn(localizedStyle)}
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="px-4 py-3 bg-white border-t border-zinc-200 flex flex-wrap items-center justify-between gap-2">
                        {shot?.imageUrl ? (
                          <>
                            {isPrimary ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                                <CheckCircle2 size={12} />
                                {t.primaryPhotoBadge}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setDishPrimaryStyle(compareDish.id, pane.style)}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-zinc-800 bg-zinc-100 hover:bg-zinc-200 px-3 py-1 rounded-full transition-colors"
                              >
                                <Check size={12} />
                                {t.useAsPrimaryBtn}
                              </button>
                            )}

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  void generateImage(compareDish.id, pane.style, isPrimary)
                                }
                                disabled={isGeneratingPane}
                                title={t.regenerateTitle(localizedStyle)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-500 hover:text-zinc-900 px-2 py-1 rounded-lg hover:bg-zinc-100 disabled:opacity-50"
                              >
                                <RefreshCw size={12} />
                                {t.reshootBtn}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleDownloadDishImage(
                                    shot.imageUrl,
                                    `${compareDish.name.replace(/[/\\?%*:|"<>]/g, '-')} - ${pane.style.replace(/\//g, '-')}.png`
                                  )
                                }
                                title={t.downloadPngTitle}
                                className="p-1.5 text-zinc-500 hover:text-zinc-900 rounded-lg hover:bg-zinc-100"
                              >
                                <Download size={14} />
                              </button>
                              {shot.driveFileUrl ? (
                                <>
                                  <a
                                    href={shot.driveFileUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={t.viewInDriveBtn}
                                    className="p-1.5 text-emerald-700 hover:text-emerald-900 rounded-lg hover:bg-emerald-50"
                                  >
                                    <ExternalLink size={14} />
                                  </a>
                                  {shot.savedWatermarkKey !== watermarkSignature && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void saveDishToDrive(
                                          compareDish.id,
                                          undefined,
                                          undefined,
                                          pane.style
                                        )
                                      }
                                      disabled={isSavingPane}
                                      title={t.watermark.reuploadWithWatermarkTitle}
                                      className="p-1.5 text-zinc-500 hover:text-zinc-900 rounded-lg hover:bg-zinc-100 disabled:opacity-50"
                                    >
                                      {isSavingPane ? (
                                        <Loader2 size={14} className="animate-spin" />
                                      ) : (
                                        <CloudUpload size={14} />
                                      )}
                                    </button>
                                  )}
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void saveDishToDrive(
                                      compareDish.id,
                                      undefined,
                                      undefined,
                                      pane.style
                                    )
                                  }
                                  disabled={isSavingPane}
                                  title={t.saveToDriveTitle}
                                  className="p-1.5 text-zinc-500 hover:text-zinc-900 rounded-lg hover:bg-zinc-100 disabled:opacity-50"
                                >
                                  {isSavingPane ? (
                                    <Loader2 size={14} className="animate-spin" />
                                  ) : (
                                    <CloudUpload size={14} />
                                  )}
                                </button>
                              )}
                            </div>
                          </>
                        ) : (
                          <span className="text-[11px] text-zinc-400">
                            {t.compareEmptyHint}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Digital Menu QR Code Modal */}
      <QrCodeModal
        isOpen={isQrModalOpen}
        onClose={() => setIsQrModalOpen(false)}
        lang={lang}
        dishes={dishes}
        selectedStyle={selectedStyle}
        publishedMenuId={publishedMenuId}
        onPublishedMenuId={setPublishedMenuId}
        restaurantName={qrRestaurantName}
        onRestaurantNameChange={setQrRestaurantName}
        subtitle={qrSubtitle}
        onSubtitleChange={setQrSubtitle}
        onSaveQrToDrive={handleSaveQrCardToDrive}
      />

      {/* Printable PDF Menu Brochure Modal */}
      <PdfBrochureModal
        isOpen={isPdfModalOpen}
        onClose={() => setIsPdfModalOpen(false)}
        dishes={dishes}
        lang={lang}
        selectedStyle={selectedStyle}
        publishedMenuId={publishedMenuId}
        onPublishedMenuId={setPublishedMenuId}
        defaultRestaurantName={
          watermarkSettings.restaurantName.trim() || qrRestaurantName
        }
        defaultSubtitle={qrSubtitle}
        watermarkSettings={watermarkSettings}
        onExported={(fileName) =>
          setStatusNotice(t.pdfBrochure.exportedNotice(fileName))
        }
      />

      <footer className="max-w-7xl mx-auto px-6 py-12 border-t border-zinc-200">
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-2 opacity-50">
            <Camera size={16} />
            <span className="text-xs font-bold uppercase tracking-widest">{t.appTitle}</span>
          </div>
          <div className="flex items-center gap-8">
            <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" rel="noopener noreferrer" className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest hover:text-zinc-900 transition-colors">
              {t.billingDocs}
            </a>
            <span className="text-[10px] font-bold text-zinc-300 uppercase tracking-widest">
              {t.poweredByFooter}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
