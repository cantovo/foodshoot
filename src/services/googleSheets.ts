/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface NutritionEstimate {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface BeveragePairing {
  wine: string;
  nonAlcoholic: string;
  rationale: string;
}

export const CORE_ALLERGENS = ['Nuts', 'Dairy', 'Soy', 'Shellfish', 'Eggs'] as const;

export interface SheetDishRow {
  name: string;
  description: string;
  price?: string;
  dietaryTags?: string[];
  allergens?: string[];
  spiceLevel?: number;
  ingredients?: string[];
  category?: string;
}

export interface ExportSheetDish {
  name: string;
  category?: string;
  price?: string;
  description: string;
  ingredients?: string[];
  dietaryTags?: string[];
  allergens?: string[];
  spiceLevel?: number;
  pairing?: BeveragePairing;
  nutrition?: NutritionEstimate;
  style: string;
  resolution: string;
  driveFileUrl?: string;
  hasImage: boolean;
}

export interface ExportedSpreadsheet {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
}

export function normalizeDietaryTag(raw: string): string | null {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;
  if (
    cleaned === 'vg' ||
    cleaned === 've' ||
    cleaned === 'vegan' ||
    cleaned === 'plant-based' ||
    cleaned === 'plant based' ||
    cleaned === '纯素' ||
    cleaned === '全素'
  ) {
    return 'Vegan';
  }
  if (
    cleaned === 'v' ||
    cleaned === 'veg' ||
    cleaned === 'vegetarian' ||
    cleaned === '素食' ||
    cleaned === '素' ||
    cleaned === '蛋奶素'
  ) {
    return 'Vegetarian';
  }
  if (
    cleaned === 'gf' ||
    cleaned === 'gluten-free' ||
    cleaned === 'gluten free' ||
    cleaned === '无麸质' ||
    cleaned === '不含麸质'
  ) {
    return 'Gluten-Free';
  }
  if (
    cleaned === 'spicy' ||
    cleaned === 'hot' ||
    cleaned === '🌶' ||
    cleaned === '🌶️' ||
    cleaned === '辣' ||
    cleaned === '辣味' ||
    cleaned === '麻辣' ||
    cleaned === '香辣' ||
    cleaned === '微辣' ||
    cleaned === '中辣' ||
    cleaned === '特辣'
  ) {
    return 'Spicy';
  }
  if (
    cleaned === 'df' ||
    cleaned === 'dairy-free' ||
    cleaned === 'dairy free' ||
    cleaned === '无乳制品' ||
    cleaned === '不含乳制品'
  ) {
    return 'Dairy-Free';
  }
  if (
    cleaned === 'nf' ||
    cleaned === 'nut-free' ||
    cleaned === 'nut free' ||
    cleaned === '无坚果'
  ) {
    return 'Nut-Free';
  }
  return raw.trim();
}

export function detectDietaryTagsFromText(text: string): string[] {
  const tags = new Set<string>();
  const lower = text.toLowerCase();

  if (/\bvegan\b|\bplant[- ]based\b|\((?:vg|ve)\)|纯素|全素/i.test(text)) {
    tags.add('Vegan');
  }
  if (/\bvegetarian\b|\bveggie\b|\((?:v|veg)\)|素食|蛋奶素/i.test(text)) {
    tags.add('Vegetarian');
  }
  if (/\bgluten[- ]free\b|\(gf\)|\bgf\b|无麸质|不含麸质/i.test(text)) {
    tags.add('Gluten-Free');
  }
  if (
    /spicy|chili|chilli|jalape|habanero|sriracha|cayenne|chipotle|vindaloo|arrabiata|hot sauce|buffalo|🌶|麻辣|香辣|辣味|微辣|中辣|重辣|特辣|水煮|剁椒|酸辣/i.test(
      lower
    )
  ) {
    tags.add('Spicy');
  }
  if (/\bdairy[- ]free\b|\(df\)|无乳制品|不含乳制品/i.test(text)) {
    tags.add('Dairy-Free');
  }

  return Array.from(tags);
}

export function normalizeSpiceLevel(raw: unknown): number | undefined {
  if (raw === null || raw === undefined || raw === '') return undefined;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return undefined;
    return Math.min(5, Math.max(1, Math.round(raw)));
  }
  const str = String(raw).trim();
  if (!str) return undefined;
  const chiliMatches = str.match(/🌶/g);
  if (chiliMatches && chiliMatches.length > 0) {
    return Math.min(5, chiliMatches.length);
  }
  const numMatch = str.match(/^(\d)(?:\s*\/\s*5)?$/);
  if (numMatch) {
    const num = Number(numMatch[1]);
    return num > 0 ? Math.min(5, num) : undefined;
  }
  const lower = str.toLowerCase();
  if (/爆辣|变态辣|extra\s*hot|very\s*hot|ghost|habanero|carolina\s*reaper|5\s*chili/.test(lower)) return 5;
  if (/特辣|重辣|hot|vindaloo|4\s*chili/.test(lower)) return 4;
  if (/中辣|medium|麻辣|水煮|剁椒|3\s*chili/.test(lower)) return 3;
  if (/小辣|香辣|辣|spicy|chili|chilli|2\s*chili/.test(lower)) return 2;
  if (/微辣|mild|1\s*chili/.test(lower)) return 1;
  return undefined;
}

export function inferSpiceLevelFromText(text: string, dietaryTags?: string[]): number | undefined {
  const chiliMatches = text.match(/🌶/g);
  if (chiliMatches && chiliMatches.length > 0) {
    return Math.min(5, chiliMatches.length);
  }
  const lower = text.toLowerCase();
  if (/爆辣|变态辣|extra\s*hot|ghost\s*pepper|reaper|scorpion|phall/.test(lower)) return 5;
  if (/特辣|重辣|habanero|vindaloo|diablo|fiery|super\s*spicy|inferno|四川水煮|毛血旺/.test(lower)) return 4;
  if (/中辣|麻辣|剁椒|泡椒|红油|buffalo|sriracha|cayenne|schezuan|sichuan|mapo|kung\s*pao|arrabbiata|jalape/i.test(lower)) return 3;
  if (/微辣|小辣|mild\s*spice|paprika|ginger\s*chili/.test(lower)) return 1;
  if (
    /spicy|chili|chilli|chipotle|hot\s*sauce|香辣|酸辣|辣味|辣子/i.test(lower) ||
    (dietaryTags || []).some((t) => t.toLowerCase() === 'spicy')
  ) {
    return 2;
  }
  return undefined;
}

export function normalizeAllergen(raw: string): string | null {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned || cleaned === 'none' || cleaned === 'n/a' || cleaned === '无') return null;

  if (
    /^(nuts?|tree\s*nuts?|peanuts?|almonds?|walnuts?|cashews?|pistachios?|pecans?|hazelnuts?|macadamia|pine\s*nuts?|坚果|花生|杏仁|核桃|腰果|松子|榛子)$/.test(
      cleaned
    )
  ) {
    return 'Nuts';
  }
  if (
    /^(dairy|milk|lactose|cheese|cream|butter|yogurt|whey|乳制品|奶制品|牛奶|芝士|奶酪|奶油|黄油|酸奶)$/.test(
      cleaned
    )
  ) {
    return 'Dairy';
  }
  if (
    /^(soy|soya|soybeans?|soy\s*sauce|tofu|edamame|miso|tamari|tempeh|大豆|黄豆|豆制品|酱油|豆腐|毛豆|味噌)$/.test(
      cleaned
    )
  ) {
    return 'Soy';
  }
  if (
    /^(shellfish|crustaceans?|shrimp|prawns?|crab|lobster|scallops?|mussels?|clams?|oysters?|calamari|squid|octopus|甲壳类|贝类|甲壳\/贝类海鲜|虾|蟹|龙虾|扇贝|蛤蜊|生蚝|牡蛎|鱿鱼)$/.test(
      cleaned
    )
  ) {
    return 'Shellfish';
  }
  if (/^(eggs?|egg\s*yolk|egg\s*white|mayo|mayonnaise|蛋|鸡蛋|蛋类|蛋黄酱)$/.test(cleaned)) {
    return 'Eggs';
  }
  return raw.trim();
}

export function detectAllergensFromText(text: string): string[] {
  const found = new Set<string>();
  // Strip explicit "-free" / "no ..." disclaimers and non-dairy plant milks before scanning
  const cleaned = text
    .toLowerCase()
    .replace(
      /\b(nut|tree\s*nut|peanut|dairy|milk|soy|shellfish|egg)s?[- ]free\b|\bno\s+(nuts?|peanuts?|dairy|milk|soy|shellfish|eggs?)\b|无坚果|不含坚果|无乳制品|不含乳制品|无奶|无大豆|无蛋/gi,
      ' '
    );

  // Nuts & peanuts
  if (
    /\b(nuts?|peanuts?|tree\s*nuts?|almonds?|walnuts?|cashews?|pistachios?|pecans?|hazelnuts?|macadamias?|pine\s*nuts?|praline|marzipan|pesto|satay|nutella)\b|坚果|花生|杏仁|核桃|腰果|开心果|碧根果|榛子|松子/i.test(
      cleaned
    )
  ) {
    found.add('Nuts');
  }

  // Dairy (ignore plant-based milks like coconut milk / almond milk / soy milk / oat milk)
  const dairyCleaned = cleaned.replace(
    /\b(coconut|almond|soy|oat|cashew|rice)\s+(milk|cream|butter|yogurt)\b/gi,
    ' '
  );
  if (
    /\b(dairy|milk|cheese|parmesan|mozzarella|cheddar|feta|ricotta|brie|gorgonzola|burrata|mascarpone|cream|butter|ghee|yogurt|tzatziki|alfredo|béchamel|bechamel|whey|gelato|ice\s*cream|cheesecake|panna\s*cotta|tiramisu|crema|queso)\b|乳制品|奶制品|牛奶|芝士|奶酪|奶油|黄油|淡奶油|酸奶|炼乳|芝士碎/i.test(
      dairyCleaned
    )
  ) {
    found.add('Dairy');
  }

  // Soy
  if (
    /\b(soy|soya|soybeans?|soy\s*sauce|tofu|edamame|miso|tamari|tempeh|teriyaki)\b|大豆|黄豆|豆制品|酱油|生抽|老抽|豆腐|豆干|千张|毛豆|味噌|照烧/i.test(
      cleaned
    )
  ) {
    found.add('Soy');
  }

  // Shellfish
  if (
    /\b(shellfish|crustaceans?|shrimp|prawns?|crab|lobster|crawfish|crayfish|langoustine|scallops?|mussels?|clams?|oysters?|calamari|squid|octopus)\b|甲壳类|贝类|虾仁|大虾|基围虾|龙虾|螃蟹|蟹肉|扇贝|干贝|蛤蜊|花甲|生蚝|牡蛎|鱿鱼|章鱼|鲍鱼/i.test(
      cleaned
    )
  ) {
    found.add('Shellfish');
  }

  // Eggs (word boundaries prevent false positives like eggplant)
  if (
    /\b(eggs?|egg\s*yolks?|egg\s*whites?|mayo|mayonnaise|aioli|hollandaise|béarnaise|bearnaise|meringue|custard|carbonara|frittata|omelettes?|quiche|brioche)\b|鸡蛋|鸭蛋|皮蛋|咸蛋|蛋黄|蛋白|蛋奶|蛋挞|美乃滋|蛋黄酱|滑蛋|蒸蛋|水煮蛋/i.test(
      cleaned
    )
  ) {
    found.add('Eggs');
  }

  return Array.from(found);
}

export function normalizeCategory(raw?: string): string {
  const cleaned = (raw || '').trim();
  if (!cleaned) return 'Entrees';
  const lower = cleaned.toLowerCase();
  if (/^(appetizers?|starters?|small plates?|hors d'oeuvres|antipasti|tapas|开胃菜|开胃前菜|前菜|凉菜|头盘|小吃)$/.test(lower)) {
    return 'Appetizers';
  }
  if (/^(entrees?|entrées?|mains?|main courses?|plates?|specials?|主菜|热菜|招牌菜|特色菜)$/.test(lower)) {
    return 'Entrees';
  }
  if (/^(desserts?|sweets?|pastries|cakes?|甜品|甜点|糕点)$/.test(lower)) {
    return 'Desserts';
  }
  if (/^(sides?|side dishes?|accompaniments?|配菜|佐餐配菜|小菜|主食)$/.test(lower)) {
    return 'Sides';
  }
  if (/^(beverages?|drinks?|cocktails?|wine|beer|coffee|tea|饮品|饮料|酒水|茶饮|咖啡|特调饮品)$/.test(lower)) {
    return 'Beverages';
  }
  if (/^(salads?|沙拉|清爽沙拉)$/.test(lower)) {
    return 'Salads';
  }
  if (/^(soups?|汤|汤品|精选汤品)$/.test(lower)) {
    return 'Soups';
  }
  return cleaned;
}

export function inferCategoryFromText(text: string): string {
  const lower = text.toLowerCase();
  if (
    /\b(tiramisu|cake|cheesecake|brownie|gelato|ice cream|sorbet|pudding|tart|pie|panna cotta|churros|mousse|cr[eè]me br[uû]l[eé]e|cookie|sundae|dessert)\b|提拉米苏|蛋糕|冰淇淋|甜品|甜点|布丁|蛋挞|慕斯|奶冻|糖水|双皮奶/.test(
      lower
    )
  ) {
    return 'Desserts';
  }
  if (
    /\b(fries|french fries|side|slaw|coleslaw|mashed potatoes|onion rings|garlic bread|edamame|steamed rice)\b|薯条|米饭|炒饭|炒面|蒜蓉面包|配菜|毛豆/.test(
      lower
    )
  ) {
    return 'Sides';
  }
  if (
    /\b(lemonade|iced tea|espresso|latte|cappuccino|cocktail|margarita|mojito|soda|juice|smoothie|beer|wine|spritz|tea|coffee)\b|柠檬水|冰茶|拿铁|美式|咖啡|鸡尾酒|果汁|气泡水|啤酒|红酒|奶茶|乌龙茶|饮品/.test(
      lower
    )
  ) {
    return 'Beverages';
  }
  if (
    /\b(wings|nachos|calamari|bruschetta|spring rolls?|egg rolls?|dumplings?|gyoza|croquettes?|dip|hummus|crispy rice|tartare|carpaccio|sliders?|appetizer|starter|soup|salad)\b|春卷|煎饺|饺子|凉拌|口水鸡|拍黄瓜|沙拉|前菜|开胃|小食|鸡翅/.test(
      lower
    )
  ) {
    return 'Appetizers';
  }
  return 'Entrees';
}

async function sheetsFetch(url: string, accessToken: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers || {}),
    },
  });

  if (res.status === 401) {
    throw new Error('DRIVE_UNAUTHORIZED');
  }
  if (res.status === 403) {
    const text = await res.text();
    if (text.toLowerCase().includes('insufficient') || text.toLowerCase().includes('scope')) {
      throw new Error('SHEETS_SCOPE_REQUIRED');
    }
    throw new Error(`Google Sheets permission error (403): ${text.slice(0, 200)}`);
  }
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Google Sheets error (${res.status}): ${text.slice(0, 200)}`);
  }
  return res;
}

function looksLikePrice(value: string): boolean {
  const v = value.trim();
  if (!v) return false;
  return /^[$€£¥₹]?\s*\d+([.,]\d{1,2})?(\s*[$€£¥₹])?$/.test(v) || /^[$€£¥₹]\s*\d/.test(v);
}

export function parseSheetRowsToDishes(rows: string[][]): {
  dishes: SheetDishRow[];
  rawMenuText: string;
} {
  const nonEmptyRows = rows
    .map((row) => row.map((cell) => String(cell ?? '').trim()))
    .filter((row) => row.some((cell) => cell.length > 0));

  if (nonEmptyRows.length === 0) {
    return { dishes: [], rawMenuText: '' };
  }

  const firstRowLower = nonEmptyRows[0].map((c) => c.toLowerCase());
  const nameHeaderIdx = firstRowLower.findIndex((c) =>
    ['name', 'dish', 'dish name', 'item', 'item name', 'title', 'menu item', '菜名', '菜品', '菜品名称', '名称'].includes(c)
  );
  const descHeaderIdx = firstRowLower.findIndex((c) =>
    ['description', 'desc', 'details', 'notes', '描述', '菜品描述', '介绍'].includes(c)
  );
  const ingredientsHeaderIdx = firstRowLower.findIndex((c) =>
    ['ingredients', 'ingredient list', 'key ingredients', '配料', '食材', '主要食材', '食材配料'].includes(c)
  );
  const priceHeaderIdx = firstRowLower.findIndex((c) =>
    ['price', 'cost', 'rate', 'amount', '价格', '单价', '售价'].includes(c)
  );
  const dietaryHeaderIdx = firstRowLower.findIndex((c) =>
    ['dietary', 'dietary tags', 'tags', 'labels', 'diet', '饮食标签', '标签', '忌口'].includes(c)
  );
  const allergensHeaderIdx = firstRowLower.findIndex((c) =>
    ['allergens', 'allergen', 'contains', 'allergy', '过敏原', '常见过敏原', '致敏原'].includes(c)
  );
  const spiceHeaderIdx = firstRowLower.findIndex((c) =>
    ['spice', 'spice level', 'spiciness', 'heat', 'heat level', '辣度', '辣度等级'].includes(c)
  );
  const categoryHeaderIdx = firstRowLower.findIndex((c) =>
    ['category', 'section', 'course', 'group', 'menu section', '分类', '菜系', '菜品分类', '餐类'].includes(c)
  );

  const hasExplicitHeader =
    nameHeaderIdx !== -1 ||
    descHeaderIdx !== -1 ||
    ingredientsHeaderIdx !== -1 ||
    priceHeaderIdx !== -1 ||
    dietaryHeaderIdx !== -1 ||
    allergensHeaderIdx !== -1 ||
    spiceHeaderIdx !== -1 ||
    categoryHeaderIdx !== -1;
  const dataRows = hasExplicitHeader ? nonEmptyRows.slice(1) : nonEmptyRows;

  const dishes: SheetDishRow[] = [];

  for (const row of dataRows) {
    if (hasExplicitHeader) {
      const nameIdx = nameHeaderIdx !== -1 ? nameHeaderIdx : 0;
      const name = row[nameIdx] || '';
      if (!name) continue;

      const price =
        priceHeaderIdx !== -1 && row[priceHeaderIdx] ? row[priceHeaderIdx] : undefined;
      let description =
        descHeaderIdx !== -1 && row[descHeaderIdx] ? row[descHeaderIdx] : '';

      const ingredientsCell =
        ingredientsHeaderIdx !== -1 && row[ingredientsHeaderIdx] ? row[ingredientsHeaderIdx] : '';
      const ingredients = ingredientsCell
        ? ingredientsCell
            .split(/[,，、;；]+/)
            .map((item) => item.trim())
            .filter(Boolean)
        : [];

      if (!description) {
        const fallbackParts = row.filter(
          (cell, idx) =>
            idx !== nameIdx &&
            idx !== priceHeaderIdx &&
            idx !== dietaryHeaderIdx &&
            idx !== allergensHeaderIdx &&
            idx !== spiceHeaderIdx &&
            idx !== categoryHeaderIdx &&
            idx !== ingredientsHeaderIdx &&
            cell.length > 0
        );
        description =
          fallbackParts.join(' — ') ||
          (ingredients.length > 0 ? ingredients.join(', ') : '');
      }

      const explicitTagCell = dietaryHeaderIdx !== -1 ? row[dietaryHeaderIdx] || '' : '';
      const explicitTags = explicitTagCell
        .split(/[,;|/]/)
        .map(normalizeDietaryTag)
        .filter((t): t is string => Boolean(t));
      const detectedTags = detectDietaryTagsFromText(
        `${name} ${description} ${ingredients.join(' ')} ${explicitTagCell}`
      );
      const mergedTags = Array.from(new Set([...explicitTags, ...detectedTags]));

      const explicitAllergenCell = allergensHeaderIdx !== -1 ? row[allergensHeaderIdx] || '' : '';
      const explicitAllergens = explicitAllergenCell
        .split(/[,，;|/]/)
        .map(normalizeAllergen)
        .filter((a): a is string => Boolean(a));
      const detectedAllergens = detectAllergensFromText(
        `${name} ${description} ${ingredients.join(' ')} ${explicitAllergenCell}`
      );
      const mergedAllergens = Array.from(new Set([...explicitAllergens, ...detectedAllergens]));

      const explicitSpiceCell = spiceHeaderIdx !== -1 ? row[spiceHeaderIdx] || '' : '';
      const spiceLevel =
        normalizeSpiceLevel(explicitSpiceCell) ??
        inferSpiceLevelFromText(`${name} ${description} ${ingredients.join(' ')}`, mergedTags);
      if (spiceLevel && spiceLevel >= 1 && !mergedTags.includes('Spicy')) {
        mergedTags.push('Spicy');
      }

      const explicitCategory = categoryHeaderIdx !== -1 ? row[categoryHeaderIdx] : '';
      const category = explicitCategory
        ? normalizeCategory(explicitCategory)
        : inferCategoryFromText(`${name} ${description} ${ingredients.join(' ')}`);

      dishes.push({
        name,
        description: description || `${name}, freshly prepared to order.`,
        price,
        dietaryTags: mergedTags,
        allergens: mergedAllergens,
        spiceLevel,
        ingredients,
        category,
      });
    } else {
      const col0 = row[0] || '';
      if (!col0) continue;
      const col1 = row[1] || '';
      const col2 = row[2] || '';

      let price: string | undefined;
      let description = '';

      if (looksLikePrice(col1) && !col2) {
        price = col1;
      } else if (looksLikePrice(col1) && col2) {
        price = col1;
        description = col2;
      } else if (col2 && looksLikePrice(col2)) {
        description = col1;
        price = col2;
      } else {
        description = [col1, col2].filter(Boolean).join(' — ');
      }

      const finalDescription = description || `${col0}, freshly prepared to order.`;
      const detectedTags = detectDietaryTagsFromText(`${col0} ${finalDescription}`);
      const detectedAllergens = detectAllergensFromText(`${col0} ${finalDescription}`);
      const spiceLevel = inferSpiceLevelFromText(`${col0} ${finalDescription}`, detectedTags);

      dishes.push({
        name: col0,
        description: finalDescription,
        price,
        dietaryTags: detectedTags,
        allergens: detectedAllergens,
        spiceLevel,
        category: inferCategoryFromText(`${col0} ${finalDescription}`),
      });
    }
  }

  const rawMenuText = dishes
    .map((d) => {
      const catText = d.category ? `[${d.category}] ` : '';
      const tagText = d.dietaryTags && d.dietaryTags.length > 0 ? ` [${d.dietaryTags.join(', ')}]` : '';
      return `${catText}${d.name}${d.price ? ` (${d.price})` : ''}${tagText} - ${d.description}`;
    })
    .join('\n');

  return { dishes, rawMenuText };
}

export async function importMenuFromGoogleSheet(
  accessToken: string,
  spreadsheetId: string
): Promise<{ title: string; dishes: SheetDishRow[]; rawMenuText: string }> {
  const metaRes = await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}?fields=properties.title,sheets.properties.title`,
    accessToken
  );
  const meta = await metaRes.json();
  const title: string = meta.properties?.title || 'Untitled Menu Sheet';
  const firstSheetTitle: string = meta.sheets?.[0]?.properties?.title || 'Sheet1';

  const range = `'${firstSheetTitle.replace(/'/g, "''")}'!A1:Z500`;
  const valuesRes = await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(range)}`,
    accessToken
  );
  const valuesData = await valuesRes.json();
  const rows: string[][] = valuesData.values || [];

  const { dishes, rawMenuText } = parseSheetRowsToDishes(rows);
  return { title, dishes, rawMenuText };
}

export async function exportMenuToGoogleSheet(
  accessToken: string,
  options: {
    dishes: ExportSheetDish[];
    folderId?: string;
    lang?: 'en' | 'zh';
  }
): Promise<ExportedSpreadsheet> {
  const isZh = options.lang === 'zh';
  const dateLabel = new Date().toISOString().slice(0, 10);
  const title = isZh
    ? `虚拟美食摄影师 — 菜单目录 (${dateLabel})`
    : `Virtual Food Photographer — Menu (${dateLabel})`;
  const sheetTitle = isZh ? '菜单目录' : 'Menu Catalog';

  const createRes = await sheetsFetch(
    'https://sheets.googleapis.com/v4/spreadsheets',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        properties: { title },
        sheets: [
          {
            properties: {
              title: sheetTitle,
              gridProperties: { frozenRowCount: 1 },
            },
          },
        ],
      }),
    }
  );

  const created = await createRes.json();
  const spreadsheetId: string = created.spreadsheetId;
  const spreadsheetUrl: string =
    created.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
  const sheetId: number = created.sheets?.[0]?.properties?.sheetId ?? 0;

  const headerRow = isZh
    ? [
        '菜品名称',
        '分类',
        '价格',
        '主要食材',
        '饮食标签',
        '常见过敏原',
        '辣度 (1-5)',
        '佐餐酒饮搭配',
        '热量 (千卡)',
        '蛋白质 (g)',
        '碳水 (g)',
        '脂肪 (g)',
        '菜品描述',
        '摄影风格',
        '分辨率',
        'Drive 图片链接',
        '状态',
      ]
    : [
        'Dish Name',
        'Category',
        'Price',
        'Ingredients',
        'Dietary Tags',
        'Allergens',
        'Spice Level (1-5)',
        'Beverage Pairings',
        'Calories (kcal)',
        'Protein (g)',
        'Carbs (g)',
        'Fats (g)',
        'Description',
        'Style',
        'Resolution',
        'Drive Photo Link',
        'Status',
      ];

  const dataRows = options.dishes.map((dish) => [
    dish.name,
    dish.category || 'Entrees',
    dish.price || '',
    dish.ingredients?.join(', ') || '',
    dish.dietaryTags?.join(', ') || '',
    dish.allergens?.join(', ') || '',
    dish.spiceLevel && dish.spiceLevel > 0 ? String(dish.spiceLevel) : '',
    dish.pairing
      ? [dish.pairing.wine, dish.pairing.nonAlcoholic].filter(Boolean).join(' / ')
      : '',
    dish.nutrition ? String(dish.nutrition.calories) : '',
    dish.nutrition ? String(dish.nutrition.proteinG) : '',
    dish.nutrition ? String(dish.nutrition.carbsG) : '',
    dish.nutrition ? String(dish.nutrition.fatG) : '',
    dish.description,
    dish.style,
    dish.resolution,
    dish.driveFileUrl || '',
    isZh
      ? dish.hasImage
        ? dish.driveFileUrl
          ? '已存至云端硬盘'
          : '已生成'
        : '待拍摄'
      : dish.hasImage
        ? dish.driveFileUrl
          ? 'Saved to Drive'
          : 'Generated'
        : 'Pending',
  ]);

  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(`'${sheetTitle}'!A1`)}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        values: [headerRow, ...dataRows],
      }),
    }
  );

  // Format header row & auto-resize columns
  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requests: [
          {
            repeatCell: {
              range: {
                sheetId,
                startRowIndex: 0,
                endRowIndex: 1,
                startColumnIndex: 0,
                endColumnIndex: headerRow.length,
              },
              cell: {
                userEnteredFormat: {
                  backgroundColor: { red: 0.094, green: 0.094, blue: 0.106 },
                  textFormat: {
                    foregroundColor: { red: 1, green: 1, blue: 1 },
                    bold: true,
                  },
                },
              },
              fields: 'userEnteredFormat(backgroundColor,textFormat)',
            },
          },
          {
            autoResizeDimensions: {
              dimensions: {
                sheetId,
                dimension: 'COLUMNS',
                startIndex: 0,
                endIndex: headerRow.length,
              },
            },
          },
        ],
      }),
    }
  );

  // Move spreadsheet into the studio Drive folder when possible
  if (options.folderId) {
    try {
      const parentRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(spreadsheetId)}?fields=parents`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (parentRes.ok) {
        const parentData = await parentRes.json();
        const prevParents = Array.isArray(parentData.parents) ? parentData.parents.join(',') : '';
        const params = new URLSearchParams({ addParents: options.folderId });
        if (prevParents) params.set('removeParents', prevParents);
        await fetch(
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
            spreadsheetId
          )}?${params.toString()}`,
          {
            method: 'PATCH',
            headers: { Authorization: `Bearer ${accessToken}` },
          }
        );
      }
    } catch {
      // Non-fatal if moving to folder fails; spreadsheet is still created in Drive
    }
  }

  return { spreadsheetId, spreadsheetUrl, title };
}
