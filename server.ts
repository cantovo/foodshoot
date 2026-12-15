/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import 'dotenv/config';
import express from 'express';
import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';

type PhotoStyle = 'Rustic/Dark' | 'Bright/Modern' | 'Social Media';
type ImageSize = '1K' | '2K' | '4K';

const STYLE_PROMPTS: Record<PhotoStyle, string> = {
  'Rustic/Dark':
    'Rustic, moody lighting, dark wood background, high contrast, professional food photography, shallow depth of field, artisanal feel.',
  'Bright/Modern':
    'Bright, airy, clean white background, natural daylight, minimalist styling, high-end restaurant aesthetic, sharp focus.',
  'Social Media':
    'Flat lay, top-down perspective, vibrant colors, trendy styling, social media aesthetic, overhead shot, perfectly arranged.',
};

const VALID_IMAGE_SIZES = new Set<ImageSize>(['1K', '2K', '4K']);

function getGeminiClient(): GoogleGenAI {
  const rawKey = (process.env.GEMINI_API_KEY || process.env.API_KEY || '')
    .trim()
    .replace(/^['"]|['"]$/g, '');
  if (!rawKey || rawKey === 'MY_GEMINI_API_KEY') {
    const err = new Error('Server is missing a valid GEMINI_API_KEY configuration.');
    (err as Error & { code?: string }).code = 'API_KEY_INVALID';
    throw err;
  }
  return new GoogleGenAI({ apiKey: rawKey });
}

function handleGeminiRouteError(
  res: express.Response,
  err: unknown,
  contextLabel: string,
  fallbackMessage: string
) {
  const rawMessage = err instanceof Error ? err.message : String(err || '');
  const errCode = (err as { code?: string } | null)?.code;

  if (
    errCode === 'API_KEY_INVALID' ||
    /API_KEY_INVALID|API key not valid|API key expired|INVALID_API_KEY/i.test(rawMessage)
  ) {
    console.warn(`${contextLabel}: configured GEMINI_API_KEY is invalid or revoked.`);
    res.status(401).json({
      code: 'API_KEY_INVALID',
      error:
        'The configured GEMINI_API_KEY is invalid or has been revoked. Please update GEMINI_API_KEY in AI Studio Settings → Secrets with a valid Gemini API key.',
    });
    return;
  }

  if (/RESOURCE_EXHAUSTED|quota|rate limit/i.test(rawMessage)) {
    console.warn(`${contextLabel}: Gemini API quota or rate limit exceeded.`);
    res.status(429).json({
      code: 'RATE_LIMITED',
      error: 'Gemini API rate limit or quota exceeded. Please try again shortly.',
    });
    return;
  }

  console.error(`${contextLabel}:`, err);

  // Extract nested JSON error message if present instead of returning raw JSON blob
  let cleanMessage = fallbackMessage;
  try {
    const parsed = JSON.parse(rawMessage) as { error?: { message?: string } };
    if (parsed?.error?.message) {
      cleanMessage = parsed.error.message;
    }
  } catch {
    if (rawMessage && !rawMessage.trim().startsWith('{')) {
      cleanMessage = rawMessage;
    }
  }

  res.status(500).json({ error: cleanMessage });
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveOAuthClientId(): string {
  const fromEnv = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim();
  if (fromEnv) return fromEnv;
  try {
    const configPath = path.join(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
        oAuthClientId?: unknown;
      };
      if (typeof parsed.oAuthClientId === 'string' && parsed.oAuthClientId.trim()) {
        return parsed.oAuthClientId.trim();
      }
    }
  } catch {
    // Fallback to empty string when no OAuth config is present
  }
  return '';
}

function sanitizeImageUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Reject malformed URLs
  }
  return undefined;
}

function isValidMenuId(id: string): boolean {
  return /^[A-Za-z0-9_-]{1,64}$/.test(id);
}

const dbPath = path.join(__dirname, 'menus.db');
const db = new Database(dbPath);

db.exec(`
  CREATE TABLE IF NOT EXISTS published_menus (
    id TEXT PRIMARY KEY,
    restaurant_name TEXT NOT NULL,
    subtitle TEXT,
    style TEXT,
    dishes_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )
`);

interface PublishedDishPayload {
  id: string;
  name: string;
  description: string;
  price?: string;
  category?: string;
  dietaryTags?: string[];
  allergens?: string[];
  spiceLevel?: number;
  pairing?: {
    wine: string;
    nonAlcoholic: string;
    rationale: string;
  };
  ingredients?: string[];
  nutrition?: {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
  };
  imageUrl?: string;
}

function sanitizeMenuPayload(body: unknown): {
  restaurantName: string;
  subtitle: string;
  style: string;
  dishes: PublishedDishPayload[];
} {
  const input = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const restaurantName = String(input.restaurantName || 'Our Menu').trim().slice(0, 120) || 'Our Menu';
  const subtitle = String(input.subtitle || '').trim().slice(0, 200);
  const style = String(input.style || 'Bright/Modern').trim().slice(0, 60);
  const rawDishes = Array.isArray(input.dishes) ? input.dishes : [];

  const dishes: PublishedDishPayload[] = rawDishes.slice(0, 200).map((item, idx) => {
    const d = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const rawNutrition =
      d.nutrition && typeof d.nutrition === 'object'
        ? (d.nutrition as Record<string, unknown>)
        : null;
    const rawPairing =
      d.pairing && typeof d.pairing === 'object'
        ? (d.pairing as Record<string, unknown>)
        : null;
    const parsedSpice = Number(d.spiceLevel);
    const wineText = rawPairing ? String(rawPairing.wine || '').trim().slice(0, 140) : '';
    const nonAlcText = rawPairing
      ? String(rawPairing.nonAlcoholic || '').trim().slice(0, 140)
      : '';
    const rationaleText = rawPairing
      ? String(rawPairing.rationale || '').trim().slice(0, 280)
      : '';

    return {
      id: String(d.id || `dish-${idx}`),
      name: String(d.name || 'Untitled Dish').trim().slice(0, 140),
      description: String(d.description || '').trim().slice(0, 600),
      price: typeof d.price === 'string' && d.price.trim() ? d.price.trim().slice(0, 40) : undefined,
      category: typeof d.category === 'string' && d.category.trim() ? d.category.trim().slice(0, 60) : 'Entrees',
      dietaryTags: Array.isArray(d.dietaryTags)
        ? d.dietaryTags.map((t) => String(t).trim()).filter(Boolean).slice(0, 10)
        : [],
      allergens: Array.isArray(d.allergens)
        ? d.allergens.map((a) => String(a).trim()).filter(Boolean).slice(0, 10)
        : [],
      spiceLevel:
        Number.isFinite(parsedSpice) && parsedSpice >= 1
          ? Math.min(5, Math.round(parsedSpice))
          : undefined,
      pairing:
        wineText || nonAlcText
          ? {
              wine: wineText,
              nonAlcoholic: nonAlcText,
              rationale: rationaleText,
            }
          : undefined,
      ingredients: Array.isArray(d.ingredients)
        ? d.ingredients.map((item) => String(item).trim()).filter(Boolean).slice(0, 30)
        : [],
      nutrition:
        rawNutrition && Number(rawNutrition.calories) > 0
          ? {
              calories: Math.max(0, Math.round(Number(rawNutrition.calories))),
              proteinG: Math.max(0, Math.round(Number(rawNutrition.proteinG || 0))),
              carbsG: Math.max(0, Math.round(Number(rawNutrition.carbsG || 0))),
              fatG: Math.max(0, Math.round(Number(rawNutrition.fatG || 0))),
            }
          : undefined,
      imageUrl: sanitizeImageUrl(d.imageUrl),
    };
  });

  return { restaurantName, subtitle, style, dishes };
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '50mb' }));

  app.get('/api/config/oauth', (_req, res) => {
    res.json({ clientId: resolveOAuthClientId() });
  });

  app.post('/api/menus', (req, res) => {
    try {
      const { restaurantName, subtitle, style, dishes } = sanitizeMenuPayload(req.body);
      if (dishes.length === 0) {
        res.status(400).json({ error: 'At least one dish is required to publish a menu.' });
        return;
      }

      const id = crypto.randomBytes(5).toString('hex');
      const now = new Date().toISOString();

      db.prepare(
        `INSERT INTO published_menus (id, restaurant_name, subtitle, style, dishes_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(id, restaurantName, subtitle, style, JSON.stringify(dishes), now, now);

      res.status(201).json({ id, restaurantName, subtitle, updatedAt: now });
    } catch (err) {
      console.error('Failed to publish menu:', err);
      res.status(500).json({ error: 'Failed to publish menu catalog.' });
    }
  });

  app.put('/api/menus/:id', (req, res) => {
    try {
      const menuId = String(req.params.id || '').trim();
      if (!isValidMenuId(menuId)) {
        res.status(400).json({ error: 'Invalid menu identifier.' });
        return;
      }
      const existing = db
        .prepare('SELECT id FROM published_menus WHERE id = ?')
        .get(menuId) as { id: string } | undefined;

      const { restaurantName, subtitle, style, dishes } = sanitizeMenuPayload(req.body);
      if (dishes.length === 0) {
        res.status(400).json({ error: 'At least one dish is required.' });
        return;
      }

      const now = new Date().toISOString();
      if (!existing) {
        const newId = menuId || crypto.randomBytes(5).toString('hex');
        db.prepare(
          `INSERT INTO published_menus (id, restaurant_name, subtitle, style, dishes_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(newId, restaurantName, subtitle, style, JSON.stringify(dishes), now, now);
        res.json({ id: newId, restaurantName, subtitle, updatedAt: now });
        return;
      }

      db.prepare(
        `UPDATE published_menus
         SET restaurant_name = ?, subtitle = ?, style = ?, dishes_json = ?, updated_at = ?
         WHERE id = ?`
      ).run(restaurantName, subtitle, style, JSON.stringify(dishes), now, menuId);

      res.json({ id: menuId, restaurantName, subtitle, updatedAt: now });
    } catch (err) {
      console.error('Failed to update menu:', err);
      res.status(500).json({ error: 'Failed to update published menu.' });
    }
  });

  app.get('/api/menus/:id', (req, res) => {
    try {
      const menuId = String(req.params.id || '').trim();
      if (!isValidMenuId(menuId)) {
        res.status(400).json({ error: 'Invalid menu identifier.' });
        return;
      }
      const row = db
        .prepare(
          `SELECT id, restaurant_name, subtitle, style, dishes_json, created_at, updated_at
           FROM published_menus WHERE id = ?`
        )
        .get(menuId) as
        | {
            id: string;
            restaurant_name: string;
            subtitle: string;
            style: string;
            dishes_json: string;
            created_at: string;
            updated_at: string;
          }
        | undefined;

      if (!row) {
        res.status(404).json({ error: 'Menu not found.' });
        return;
      }

      res.json({
        id: row.id,
        restaurantName: row.restaurant_name,
        subtitle: row.subtitle,
        style: row.style,
        dishes: JSON.parse(row.dishes_json),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      });
    } catch (err) {
      console.error('Failed to fetch menu:', err);
      res.status(500).json({ error: 'Failed to load menu catalog.' });
    }
  });

  app.post('/api/ai/parse-menu', async (req, res) => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const menuText = typeof body.menuText === 'string' ? body.menuText.trim() : '';
      const lang = body.lang === 'zh' ? 'zh' : 'en';

      if (!menuText) {
        res.status(400).json({ error: 'Menu text is required.' });
        return;
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `Parse the following restaurant menu text (which may be in English, Chinese, or bilingual) into a JSON array of dishes.
Each dish must have:
- "name": the dish name (preserve the original language from the menu)
- "description": an appetizing culinary description (if missing from the input, write a brief professional culinary description in ${lang === 'zh' ? 'Simplified Chinese (or matching the dish language if English)' : 'the same language as the dish name'} based on the dish name)
- "category": the menu section for the dish using canonical English keys ("Appetizers", "Salads", "Soups", "Entrees", "Sides", "Desserts", "Beverages"). Normalize variants like Starters/开胃菜/前菜/凉菜 -> "Appetizers", Mains/主菜/热菜 -> "Entrees", Drinks/饮品/饮料 -> "Beverages", 甜品/甜点 -> "Desserts", 配菜 -> "Sides".
- "price": optional string containing the price exactly as formatted in the menu (e.g. "$16.50", "¥48", "€18"). Only include "price" if a price is present for that dish; otherwise omit it or leave it empty.
- "ingredients": array of 3-8 concise key ingredients for the dish (extracted from the menu text and culinary composition), written in the same language as the dish name.
- "dietaryTags": array of applicable dietary tags detected from explicit markers (such as (V), (VG), (GF), (DF), 🌶️, 素食, 纯素, 无麸质, 辣/麻辣/香辣) OR clear culinary/ingredient cues in the dish name or description. Use canonical English labels from: "Vegetarian", "Vegan", "Gluten-Free", "Spicy", "Dairy-Free". Return [] if none apply.
- "allergens": array of common food allergens present or strongly implied by the dish name, description, or ingredients (e.g. peanuts/tree nuts -> "Nuts"; butter/cream/cheese/milk/yogurt -> "Dairy"; soy sauce/tofu/edamame/miso -> "Soy"; shrimp/crab/lobster/mussels/clams/scallops/oysters -> "Shellfish"; eggs/mayo/aioli/custard -> "Eggs"). Use ONLY canonical English labels from: "Nuts", "Dairy", "Soy", "Shellfish", "Eggs". Return [] if none apply.
- "spiceLevel": integer from 0 to 5 representing heat level based on chili markers or spicy ingredients (0 = not spicy/mild, 1 = gentle warmth/微辣, 2 = mild-medium heat/小辣/香辣, 3 = medium heat/中辣/麻辣/jalapeño/sriracha, 4 = hot/特辣/habanero/vindaloo, 5 = extra hot/爆辣/ghost pepper).
- "nutrition": estimated per-serving nutrition object with integer fields "calories" (kcal), "proteinG" (grams), "carbsG" (grams), and "fatG" (grams) based on typical restaurant portion sizes and ingredients.
- "pairing": sommelier wine and beverage pairing object with "wine" (specific wine, sake, or cocktail pairing), "nonAlcoholic" (craft zero-proof mocktail or specialty tea), and "rationale" (1 brief sentence explaining the flavor pairing), written in ${lang === 'zh' ? 'Simplified Chinese' : 'English'}.

Menu Text:
${menuText}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                description: { type: Type.STRING },
                category: { type: Type.STRING },
                price: { type: Type.STRING },
                ingredients: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                dietaryTags: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                allergens: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                spiceLevel: { type: Type.INTEGER },
                nutrition: {
                  type: Type.OBJECT,
                  properties: {
                    calories: { type: Type.INTEGER },
                    proteinG: { type: Type.INTEGER },
                    carbsG: { type: Type.INTEGER },
                    fatG: { type: Type.INTEGER },
                  },
                  required: ['calories', 'proteinG', 'carbsG', 'fatG'],
                },
                pairing: {
                  type: Type.OBJECT,
                  properties: {
                    wine: { type: Type.STRING },
                    nonAlcoholic: { type: Type.STRING },
                    rationale: { type: Type.STRING },
                  },
                  required: ['wine', 'nonAlcoholic', 'rationale'],
                },
              },
              required: [
                'name',
                'description',
                'category',
                'ingredients',
                'dietaryTags',
                'allergens',
                'spiceLevel',
                'nutrition',
                'pairing',
              ],
            },
          },
        },
      });

      const parsedDishes = JSON.parse(response.text || '[]');
      res.json({ dishes: Array.isArray(parsedDishes) ? parsedDishes : [] });
    } catch (err: any) {
      handleGeminiRouteError(res, err, 'Failed to parse menu with Gemini', 'Failed to parse menu.');
    }
  });

  app.post('/api/ai/estimate-nutrition', async (req, res) => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const rawDishes = Array.isArray(body.dishes) ? body.dishes : [];
      if (rawDishes.length === 0) {
        res.json({ estimates: [] });
        return;
      }

      const payload = rawDishes.slice(0, 200).map((item, fallbackIdx) => {
        const d = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        return {
          index: Number.isFinite(Number(d.index)) ? Number(d.index) : fallbackIdx,
          name: String(d.name || '').trim().slice(0, 160),
          description: String(d.description || '').trim().slice(0, 600),
          ingredients: Array.isArray(d.ingredients)
            ? d.ingredients.map((ing) => String(ing).trim()).filter(Boolean).slice(0, 30)
            : [],
        };
      });

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `Estimate realistic per-serving nutritional values (calories in kcal, proteinG, carbsG, fatG in grams) for each restaurant dish below based on typical restaurant portion sizes and ingredients.
If a dish has an empty "ingredients" array, also provide 3-8 primary ingredients in "ingredients" matching the dish's language.
Return a JSON array with one object per dish matching its "index".

Dishes:
${JSON.stringify(payload)}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                index: { type: Type.INTEGER },
                calories: { type: Type.INTEGER },
                proteinG: { type: Type.INTEGER },
                carbsG: { type: Type.INTEGER },
                fatG: { type: Type.INTEGER },
                ingredients: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ['index', 'calories', 'proteinG', 'carbsG', 'fatG'],
            },
          },
        },
      });

      const estimates = JSON.parse(response.text || '[]');
      res.json({ estimates: Array.isArray(estimates) ? estimates : [] });
    } catch (err: any) {
      handleGeminiRouteError(res, err, 'Nutrition estimation error', 'Failed to estimate nutrition.');
    }
  });

  app.post('/api/ai/suggest-pairings', async (req, res) => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const rawDishes = Array.isArray(body.dishes) ? body.dishes : [];
      const lang = body.lang === 'zh' ? 'zh' : 'en';

      if (rawDishes.length === 0) {
        res.json({ recommendations: [] });
        return;
      }

      const payload = rawDishes.slice(0, 200).map((item, fallbackIdx) => {
        const d = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        return {
          index: Number.isFinite(Number(d.index)) ? Number(d.index) : fallbackIdx,
          name: String(d.name || '').trim().slice(0, 160),
          category: String(d.category || 'Entrees').trim().slice(0, 60),
          description: String(d.description || '').trim().slice(0, 600),
          ingredients: Array.isArray(d.ingredients)
            ? d.ingredients.map((ing) => String(ing).trim()).filter(Boolean).slice(0, 30)
            : [],
          dietaryTags: Array.isArray(d.dietaryTags)
            ? d.dietaryTags.map((tag) => String(tag).trim()).filter(Boolean).slice(0, 10)
            : [],
          spiceLevel: Number.isFinite(Number(d.spiceLevel)) ? Number(d.spiceLevel) : 0,
        };
      });

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: `Act as a master sommelier and craft beverage director. For each restaurant dish below, recommend:
1. "wine": a thoughtful wine pairing (varietal, region, or style; or craft beer/sake/signature cocktail when it pairs even better with the cuisine).
2. "nonAlcoholic": an elevated zero-proof pairing (artisan tea, botanical mocktail, shrub, or craft refresher).
3. "rationale": 1 concise sentence explaining why the flavor, acidity, sweetness, tannins, or spice balance complements the dish.

Write all fields ("wine", "nonAlcoholic", "rationale") in ${lang === 'zh' ? 'Simplified Chinese' : 'English'}.
Return a JSON array with one object per dish matching its "index".

Dishes:
${JSON.stringify(payload)}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                index: { type: Type.INTEGER },
                wine: { type: Type.STRING },
                nonAlcoholic: { type: Type.STRING },
                rationale: { type: Type.STRING },
              },
              required: ['index', 'wine', 'nonAlcoholic', 'rationale'],
            },
          },
        },
      });

      const recommendations = JSON.parse(response.text || '[]');
      res.json({ recommendations: Array.isArray(recommendations) ? recommendations : [] });
    } catch (err: any) {
      handleGeminiRouteError(res, err, 'Beverage pairing error', 'Failed to suggest beverage pairings.');
    }
  });

  app.post('/api/ai/generate-image', async (req, res) => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const name = typeof body.name === 'string' ? body.name.trim().slice(0, 160) : '';
      const description = typeof body.description === 'string' ? body.description.trim().slice(0, 600) : '';
      const ingredients = Array.isArray(body.ingredients)
        ? body.ingredients.map((ing) => String(ing).trim()).filter(Boolean).slice(0, 30)
        : [];
      const rawStyle = typeof body.style === 'string' ? body.style : 'Bright/Modern';
      const targetStyle: PhotoStyle =
        rawStyle in STYLE_PROMPTS ? (rawStyle as PhotoStyle) : 'Bright/Modern';
      const rawSize = typeof body.imageSize === 'string' ? body.imageSize : '1K';
      const imageSize: ImageSize = VALID_IMAGE_SIZES.has(rawSize as ImageSize)
        ? (rawSize as ImageSize)
        : '1K';

      if (!name) {
        res.status(400).json({ error: 'Dish name is required to generate an image.' });
        return;
      }

      const ai = getGeminiClient();
      const ingredientsClause =
        ingredients.length > 0
          ? ` Key ingredients to feature visibly: ${ingredients.join(', ')}.`
          : '';
      const prompt = `High-end professional food photography of ${name}: ${description}.${ingredientsClause} Style: ${STYLE_PROMPTS[targetStyle]}. 8k resolution, cinematic lighting, appetizing, commercial quality.`;

      const response = await ai.models.generateContent({
        model: 'gemini-3-pro-image-preview',
        contents: {
          parts: [{ text: prompt }],
        },
        config: {
          imageConfig: {
            aspectRatio: '1:1',
            imageSize,
          },
        },
      });

      let imageUrl = '';
      for (const part of response.candidates?.[0]?.content?.parts || []) {
        if (part.inlineData?.data) {
          const mimeType = part.inlineData.mimeType || 'image/png';
          imageUrl = `data:${mimeType};base64,${part.inlineData.data}`;
          break;
        }
      }

      if (!imageUrl) {
        res.status(502).json({ error: 'No image data returned from Gemini.' });
        return;
      }

      res.json({ imageUrl });
    } catch (err: any) {
      handleGeminiRouteError(res, err, 'Image generation error', 'Image generation failed.');
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Virtual Food Photographer server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
