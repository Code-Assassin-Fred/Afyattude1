import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeFoodPortionMacros, sumMealMacros } from '@afyattude/clinical-math';
import { DatabaseService } from './database.service.js';
import { CryptoAuthService } from '../modules/identity/crypto-auth.service.js';

function deterministicUuid(namespace: string, key: string): string {
  const hash = crypto.createHash('sha256').update(`${namespace}:${key}`).digest('hex');
  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    `4${hash.slice(13, 16)}`,
    `8${hash.slice(17, 20)}`,
    hash.slice(20, 32),
  ].join('-');
}

export interface SeedFoodSpec {
  extId: string;
  name: string;
  localNames?: string[];
  category: string;
  group: 'approved' | 'moderate_limit' | 'avoid';
  unit: string;
  grams: number;
  measure: string;
  kcal: number;
  carbs: number;
  fiber: number;
  protein: number;
  fat: number;
  sugar?: number;
  gi?: number | null;
  barcode?: string | null;
  source?: 'kfct_2018' | 'usda_fdc' | 'open_food_facts' | 'admin_custom';
}

export const SEED_FOODS: SeedFoodSpec[] = [
  // === KENYAN LEAFY GREENS & TRADITIONAL VEGETABLES (KFCT 2018) ===
  { extId: 'kfct-001', name: 'Sukuma Wiki (Collard Greens, Raw)', localNames: ['sukuma wiki', 'collards'], category: 'Leafy Vegetables', group: 'approved', unit: 'cup', grams: 100, measure: '1 packed cup chopped (100g)', kcal: 32, carbs: 5.4, fiber: 4.0, protein: 3.0, fat: 0.6, sugar: 0.5, gi: 15 },
  { extId: 'kfct-002', name: 'Sukuma Wiki (Collard Greens, Steamed/Sauteed)', localNames: ['sukuma', 'mboga'], category: 'Leafy Vegetables', group: 'approved', unit: 'cup', grams: 150, measure: '1 cup cooked (150g)', kcal: 62, carbs: 4.8, fiber: 3.6, protein: 2.8, fat: 4.2, sugar: 0.5, gi: 15 },
  { extId: 'kfct-003', name: 'Terere (Amaranth Leaves, Boiled)', localNames: ['terere', 'mchicha', 'dodo'], category: 'Leafy Vegetables', group: 'approved', unit: 'cup', grams: 130, measure: '1 cup cooked (130g)', kcal: 23, carbs: 4.0, fiber: 2.2, protein: 2.5, fat: 0.3, sugar: 0.4, gi: 15 },
  { extId: 'kfct-004', name: 'Managu / Osuga (African Nightshade, Cooked)', localNames: ['managu', 'osuga', 'mnavu'], category: 'Leafy Vegetables', group: 'approved', unit: 'cup', grams: 140, measure: '1 cup cooked (140g)', kcal: 38, carbs: 5.7, fiber: 3.1, protein: 3.2, fat: 0.7, sugar: 0.5, gi: 15 },
  { extId: 'kfct-005', name: 'Saga / Dek (Spider Plant Leaves, Cooked)', localNames: ['saga', 'saget', 'dek', 'chinsaga'], category: 'Leafy Vegetables', group: 'approved', unit: 'cup', grams: 140, measure: '1 cup cooked (140g)', kcal: 40, carbs: 5.2, fiber: 2.9, protein: 3.8, fat: 0.8, sugar: 0.4, gi: 15 },
  { extId: 'kfct-006', name: 'Kunde Leaves (Cowpea Leaves, Boiled)', localNames: ['kunde', 'likhovi'], category: 'Leafy Vegetables', group: 'approved', unit: 'cup', grams: 130, measure: '1 cup cooked (130g)', kcal: 34, carbs: 5.0, fiber: 2.8, protein: 3.5, fat: 0.4, sugar: 0.4, gi: 15 },
  { extId: 'kfct-007', name: 'Mrenda (Jute Mallow, Cooked)', localNames: ['mrenda', 'apoth', 'mlenda'], category: 'Leafy Vegetables', group: 'approved', unit: 'cup', grams: 150, measure: '1 cup cooked (150g)', kcal: 35, carbs: 5.5, fiber: 2.5, protein: 3.1, fat: 0.4, sugar: 0.5, gi: 15 },
  { extId: 'kfct-008', name: 'Mito (Crotalaria Leaves, Cooked)', localNames: ['mito', 'miro'], category: 'Leafy Vegetables', group: 'approved', unit: 'cup', grams: 130, measure: '1 cup cooked (130g)', kcal: 36, carbs: 4.9, fiber: 2.7, protein: 3.4, fat: 0.5, sugar: 0.3, gi: 15 },
  { extId: 'kfct-009', name: 'Seveve / Malenge Leaves (Pumpkin Leaves, Cooked)', localNames: ['seveve', 'kahurura', 'susuni'], category: 'Leafy Vegetables', group: 'approved', unit: 'cup', grams: 130, measure: '1 cup cooked (130g)', kcal: 29, carbs: 3.9, fiber: 2.4, protein: 3.2, fat: 0.4, sugar: 0.4, gi: 15 },
  { extId: 'kfct-010', name: 'White Cabbage (Steamed/Stir-fried)', localNames: ['kabichi', 'cabbage'], category: 'Leafy Vegetables', group: 'approved', unit: 'cup', grams: 150, measure: '1 cup shredded cooked (150g)', kcal: 31, carbs: 5.5, fiber: 2.3, protein: 1.3, fat: 0.6, sugar: 2.8, gi: 15 },
  { extId: 'kfct-011', name: 'Red Cabbage (Raw)', localNames: ['kabichi nyekundu'], category: 'Leafy Vegetables', group: 'approved', unit: 'cup', grams: 90, measure: '1 cup shredded (90g)', kcal: 31, carbs: 7.4, fiber: 2.1, protein: 1.4, fat: 0.2, sugar: 3.8, gi: 15 },
  { extId: 'kfct-012', name: 'Spinach (Kenyan, Steamed)', localNames: ['spinachi', 'spinach'], category: 'Leafy Vegetables', group: 'approved', unit: 'cup', grams: 150, measure: '1 cup cooked (150g)', kcal: 23, carbs: 3.8, fiber: 2.4, protein: 3.0, fat: 0.3, sugar: 0.4, gi: 15 },
  { extId: 'kfct-013', name: 'Kachumbari (Tomato, Onion & Coriander Salad)', localNames: ['kachumbari'], category: 'Vegetables', group: 'approved', unit: 'cup', grams: 120, measure: '0.5 cup serving (120g)', kcal: 24, carbs: 5.0, fiber: 1.4, protein: 1.0, fat: 0.2, sugar: 2.9, gi: 15 },
  { extId: 'kfct-014', name: 'Tomatoes (Raw, Red Ripe)', localNames: ['nyanya', 'tomato'], category: 'Vegetables', group: 'approved', unit: 'medium', grams: 120, measure: '1 medium tomato (120g)', kcal: 18, carbs: 3.9, fiber: 1.2, protein: 0.9, fat: 0.2, sugar: 2.6, gi: 15 },
  { extId: 'kfct-015', name: 'Red Onion (Raw)', localNames: ['kitunguu maji', 'onion'], category: 'Vegetables', group: 'approved', unit: 'medium', grams: 100, measure: '1 medium onion (100g)', kcal: 40, carbs: 9.3, fiber: 1.7, protein: 1.1, fat: 0.1, sugar: 4.2, gi: 15 },
  { extId: 'kfct-016', name: 'Broccoli (Steamed)', localNames: ['broccoli'], category: 'Vegetables', group: 'approved', unit: 'cup', grams: 150, measure: '1 cup florets (150g)', kcal: 35, carbs: 7.2, fiber: 3.3, protein: 2.4, fat: 0.4, sugar: 1.4, gi: 15 },
  { extId: 'kfct-017', name: 'Cauliflower (Steamed/Riced)', localNames: ['cauliflower'], category: 'Vegetables', group: 'approved', unit: 'cup', grams: 125, measure: '1 cup florets (125g)', kcal: 25, carbs: 5.0, fiber: 2.0, protein: 1.9, fat: 0.3, sugar: 1.9, gi: 15 },
  { extId: 'kfct-018', name: 'Zucchini / Courgette (Sauteed)', localNames: ['courgette', 'zucchini'], category: 'Vegetables', group: 'approved', unit: 'cup', grams: 140, measure: '1 cup sliced (140g)', kcal: 21, carbs: 3.4, fiber: 1.1, protein: 1.2, fat: 0.4, sugar: 2.2, gi: 15 },
  { extId: 'kfct-019', name: 'Eggplant / Aubergine (Stewed)', localNames: ['mbiringanya', 'biringanya'], category: 'Vegetables', group: 'approved', unit: 'cup', grams: 130, measure: '1 cup cubed (130g)', kcal: 35, carbs: 8.6, fiber: 2.5, protein: 0.8, fat: 0.2, sugar: 3.2, gi: 15 },
  { extId: 'kfct-020', name: 'French Beans / Green Beans (Steamed)', localNames: ['mishiri', 'french beans'], category: 'Vegetables', group: 'approved', unit: 'cup', grams: 125, measure: '1 cup (125g)', kcal: 35, carbs: 7.9, fiber: 3.2, protein: 1.9, fat: 0.3, sugar: 3.6, gi: 15 },
  { extId: 'kfct-021', name: 'Okra / Lady Fingers (Stewed)', localNames: ['mabenda', 'bamia', 'okra'], category: 'Vegetables', group: 'approved', unit: 'cup', grams: 130, measure: '1 cup sliced (130g)', kcal: 33, carbs: 7.5, fiber: 3.2, protein: 1.9, fat: 0.2, sugar: 1.5, gi: 20 },
  { extId: 'kfct-022', name: 'Green Bell Pepper (Hoho)', localNames: ['hoho', 'pilipili hoho'], category: 'Vegetables', group: 'approved', unit: 'medium', grams: 120, measure: '1 medium pepper (120g)', kcal: 20, carbs: 4.6, fiber: 1.7, protein: 0.9, fat: 0.2, sugar: 2.4, gi: 15 },
  { extId: 'kfct-023', name: 'Red Bell Pepper', localNames: ['hoho nyekundu'], category: 'Vegetables', group: 'approved', unit: 'medium', grams: 120, measure: '1 medium pepper (120g)', kcal: 31, carbs: 6.0, fiber: 2.1, protein: 1.0, fat: 0.3, sugar: 4.2, gi: 15 },
  { extId: 'kfct-024', name: 'Cucumber (Fresh, With Peel)', localNames: ['tango', 'cucumber'], category: 'Vegetables', group: 'approved', unit: 'cup', grams: 100, measure: '1 cup sliced (100g)', kcal: 15, carbs: 3.6, fiber: 0.5, protein: 0.7, fat: 0.1, sugar: 1.7, gi: 15 },
  { extId: 'kfct-025', name: 'Lettuce (Romaine/Cos)', localNames: ['saladi', 'lettuce'], category: 'Leafy Vegetables', group: 'approved', unit: 'cup', grams: 85, measure: '2 cups shredded (85g)', kcal: 17, carbs: 3.3, fiber: 2.1, protein: 1.2, fat: 0.3, sugar: 1.2, gi: 15 },
  { extId: 'kfct-026', name: 'Mushrooms (Button, Sauteed)', localNames: ['uyoga', 'mushrooms'], category: 'Vegetables', group: 'approved', unit: 'cup', grams: 100, measure: '1 cup sliced (100g)', kcal: 28, carbs: 4.1, fiber: 1.5, protein: 2.9, fat: 0.4, sugar: 1.7, gi: 10 },
  { extId: 'kfct-027', name: 'Carrots (Raw/Steamed)', localNames: ['karoti', 'carrots'], category: 'Vegetables', group: 'moderate_limit', unit: 'medium', grams: 80, measure: '1 medium carrot (80g)', kcal: 41, carbs: 9.6, fiber: 2.8, protein: 0.9, fat: 0.2, sugar: 4.7, gi: 39 },
  { extId: 'kfct-028', name: 'Green Peas (Garden Peas, Boiled)', localNames: ['minji', 'peas'], category: 'Vegetables', group: 'moderate_limit', unit: 'cup', grams: 145, measure: '1 cup cooked (145g)', kcal: 84, carbs: 15.6, fiber: 5.5, protein: 5.4, fat: 0.2, sugar: 5.9, gi: 48 },
  { extId: 'kfct-029', name: 'Butternut Squash (Roasted/Boiled)', localNames: ['butternut', 'malenge'], category: 'Vegetables', group: 'moderate_limit', unit: 'cup', grams: 140, measure: '1 cup cubed (140g)', kcal: 45, carbs: 11.7, fiber: 2.0, protein: 1.0, fat: 0.1, sugar: 2.2, gi: 51 },
  { extId: 'kfct-030', name: 'Pumpkin (Malenge, Boiled)', localNames: ['malenge', 'pumpkin'], category: 'Vegetables', group: 'moderate_limit', unit: 'cup', grams: 150, measure: '1 cup mashed (150g)', kcal: 26, carbs: 6.5, fiber: 1.1, protein: 1.0, fat: 0.1, sugar: 2.8, gi: 64 },
  { extId: 'kfct-031', name: 'Beetroot (Boiled)', localNames: ['beetroot'], category: 'Vegetables', group: 'moderate_limit', unit: 'cup', grams: 130, measure: '1 cup sliced (130g)', kcal: 44, carbs: 10.0, fiber: 2.0, protein: 1.7, fat: 0.2, sugar: 8.0, gi: 64 },
  { extId: 'kfct-032', name: 'Asparagus (Steamed)', localNames: ['asparagus'], category: 'Vegetables', group: 'approved', unit: 'spears', grams: 100, measure: '6 spears (100g)', kcal: 22, carbs: 4.1, fiber: 2.0, protein: 2.4, fat: 0.2, sugar: 1.3, gi: 15 },
  { extId: 'kfct-033', name: 'Celery (Raw)', localNames: ['celery'], category: 'Vegetables', group: 'approved', unit: 'stalks', grams: 100, measure: '2 large stalks (100g)', kcal: 16, carbs: 3.0, fiber: 1.6, protein: 0.7, fat: 0.2, sugar: 1.3, gi: 15 },
  { extId: 'kfct-034', name: 'Garlic (Fresh)', localNames: ['kitunguu saumu', 'saumu'], category: 'Herbs & Spices', group: 'approved', unit: 'cloves', grams: 10, measure: '3 cloves (10g)', kcal: 149, carbs: 33.1, fiber: 2.1, protein: 6.4, fat: 0.5, sugar: 1.0, gi: 15 },
  { extId: 'kfct-035', name: 'Ginger Root (Fresh)', localNames: ['tangawizi', 'ginger'], category: 'Herbs & Spices', group: 'approved', unit: 'tbsp', grams: 15, measure: '1 tbsp grated (15g)', kcal: 80, carbs: 17.8, fiber: 2.0, protein: 1.8, fat: 0.8, sugar: 1.7, gi: 15 },
  { extId: 'kfct-036', name: 'Coriander / Dhania (Fresh Leaves)', localNames: ['dhania', 'cilantro'], category: 'Herbs & Spices', group: 'approved', unit: 'tbsp', grams: 15, measure: '0.25 cup chopped (15g)', kcal: 23, carbs: 3.7, fiber: 2.8, protein: 2.1, fat: 0.5, sugar: 0.9, gi: 15 },
  { extId: 'kfct-037', name: 'Kale (Curly, Raw)', localNames: ['kale'], category: 'Leafy Vegetables', group: 'approved', unit: 'cup', grams: 70, measure: '1 cup chopped (70g)', kcal: 49, carbs: 8.8, fiber: 3.6, protein: 4.3, fat: 0.9, sugar: 2.3, gi: 15 },
  { extId: 'kfct-038', name: 'Brussels Sprouts (Roasted)', localNames: ['brussels sprouts'], category: 'Vegetables', group: 'approved', unit: 'cup', grams: 130, measure: '1 cup (130g)', kcal: 43, carbs: 9.0, fiber: 3.8, protein: 3.4, fat: 0.3, sugar: 2.2, gi: 15 },
  { extId: 'kfct-039', name: 'Leeks (Sauteed)', localNames: ['leeks'], category: 'Vegetables', group: 'approved', unit: 'cup', grams: 100, measure: '1 cup sliced (100g)', kcal: 61, carbs: 14.2, fiber: 1.8, protein: 1.5, fat: 0.3, sugar: 3.9, gi: 15 },
  { extId: 'kfct-040', name: 'Radish (Raw)', localNames: ['radish'], category: 'Vegetables', group: 'approved', unit: 'cup', grams: 100, measure: '1 cup sliced (100g)', kcal: 16, carbs: 3.4, fiber: 1.6, protein: 0.7, fat: 0.1, sugar: 1.9, gi: 15 },

  // === KENYAN STAPLES, GRAINS, TUBERS & MIXED DISHES ===
  { extId: 'kfct-041', name: 'Ugali (White Maize Meal, Stiff Porridge)', localNames: ['ugali', 'sima', 'sembe'], category: 'Grains & Staples', group: 'avoid', unit: 'piece', grams: 180, measure: '1 medium serving/slice (180g)', kcal: 122, carbs: 26.5, fiber: 1.8, protein: 2.5, fat: 0.5, sugar: 0.3, gi: 74 },
  { extId: 'kfct-042', name: 'Brown Ugali (Wimbi & Whole Maize Blend)', localNames: ['ugali wa wimbi', 'brown ugali'], category: 'Grains & Staples', group: 'moderate_limit', unit: 'piece', grams: 160, measure: '1 small-medium serving (160g)', kcal: 118, carbs: 23.4, fiber: 3.4, protein: 3.1, fat: 0.9, sugar: 0.4, gi: 56 },
  { extId: 'kfct-043', name: 'Fermented Millet Uji (Wimbi Porridge, Unsweetened)', localNames: ['uji', 'wimbi uji', 'millet porridge'], category: 'Grains & Staples', group: 'moderate_limit', unit: 'cup', grams: 240, measure: '1 standard mug (240g)', kcal: 68, carbs: 14.2, fiber: 2.1, protein: 1.8, fat: 0.5, sugar: 0.4, gi: 52 },
  { extId: 'kfct-044', name: 'Fermented Millet Uji (Sweetened with Sugar)', localNames: ['uji ya sukari'], category: 'Grains & Staples', group: 'avoid', unit: 'cup', grams: 240, measure: '1 standard mug (240g)', kcal: 96, carbs: 21.0, fiber: 1.9, protein: 1.6, fat: 0.5, sugar: 7.5, gi: 72 },
  { extId: 'kfct-045', name: 'Sorghum Uji (Mtama Porridge, Unsweetened)', localNames: ['uji ya mtama', 'sorghum porridge'], category: 'Grains & Staples', group: 'moderate_limit', unit: 'cup', grams: 240, measure: '1 standard mug (240g)', kcal: 70, carbs: 14.8, fiber: 1.9, protein: 2.1, fat: 0.6, sugar: 0.3, gi: 54 },
  { extId: 'kfct-046', name: 'Nduma (Arrowroots / Taro, Boiled)', localNames: ['nduma', 'arrowroot', 'magimbi'], category: 'Tubers & Roots', group: 'moderate_limit', unit: 'slices', grams: 150, measure: '2 medium slices (150g)', kcal: 112, carbs: 26.0, fiber: 4.1, protein: 1.5, fat: 0.1, sugar: 1.0, gi: 54 },
  { extId: 'kfct-047', name: 'Ngwaci (Kenyan Sweet Potato, Boiled)', localNames: ['ngwaci', 'viazi vitamu'], category: 'Tubers & Roots', group: 'moderate_limit', unit: 'medium', grams: 150, measure: '1 small-medium tuber (150g)', kcal: 86, carbs: 20.1, fiber: 3.0, protein: 1.6, fat: 0.1, sugar: 4.2, gi: 54 },
  { extId: 'kfct-048', name: 'Muhogo (Cassava, Boiled)', localNames: ['muhogo', 'mihogo', 'cassava'], category: 'Tubers & Roots', group: 'avoid', unit: 'pieces', grams: 150, measure: '2 medium pieces (150g)', kcal: 160, carbs: 38.1, fiber: 1.8, protein: 1.4, fat: 0.3, sugar: 1.7, gi: 74 },
  { extId: 'kfct-049', name: 'Matoke (Green Plantain, Boiled/Stewed)', localNames: ['matoke', 'ndizi mbichi'], category: 'Tubers & Roots', group: 'moderate_limit', unit: 'cup', grams: 160, measure: '1 cup stewed (160g)', kcal: 116, carbs: 28.0, fiber: 2.3, protein: 1.2, fat: 0.4, sugar: 1.2, gi: 55 },
  { extId: 'kfct-050', name: 'Githeri (Boiled Maize & Red Beans)', localNames: ['githeri', 'nyoyo', 'muthokoi'], category: 'Mixed Dishes', group: 'moderate_limit', unit: 'cup', grams: 200, measure: '1 cup (200g)', kcal: 138, carbs: 25.0, fiber: 5.8, protein: 6.8, fat: 1.2, sugar: 1.1, gi: 48 },
  { extId: 'kfct-051', name: 'Mukimo (Mashed Potatoes, Peas, Maize & Greens)', localNames: ['mukimo', 'irio'], category: 'Mixed Dishes', group: 'avoid', unit: 'cup', grams: 200, measure: '1 cup scoop (200g)', kcal: 126, carbs: 24.5, fiber: 3.4, protein: 3.8, fat: 1.4, sugar: 1.6, gi: 68 },
  { extId: 'kfct-052', name: 'Irish Potatoes (Boiled, Skin On)', localNames: ['viazi', 'waru', 'potatoes'], category: 'Tubers & Roots', group: 'avoid', unit: 'medium', grams: 150, measure: '2 small potatoes (150g)', kcal: 87, carbs: 20.1, fiber: 1.8, protein: 1.9, fat: 0.1, sugar: 0.9, gi: 78 },
  { extId: 'kfct-053', name: 'Potato Chips / French Fries (Deep Fried)', localNames: ['chips', 'viazi karai'], category: 'Tubers & Roots', group: 'avoid', unit: 'serving', grams: 150, measure: '1 regular packet (150g)', kcal: 312, carbs: 41.4, fiber: 3.8, protein: 3.4, fat: 14.7, sugar: 0.3, gi: 75 },
  { extId: 'kfct-054', name: 'Chapati (White Wheat Flour, Pan-Fried)', localNames: ['chapo', 'chapati'], category: 'Grains & Staples', group: 'avoid', unit: 'piece', grams: 90, measure: '1 medium chapati (90g)', kcal: 297, carbs: 46.2, fiber: 2.2, protein: 7.4, fat: 9.2, sugar: 1.8, gi: 70 },
  { extId: 'kfct-055', name: 'Whole Wheat Chapati (Atta Mark 1)', localNames: ['chapati ya brown', 'atta chapati'], category: 'Grains & Staples', group: 'moderate_limit', unit: 'piece', grams: 85, measure: '1 medium chapati (85g)', kcal: 265, carbs: 42.0, fiber: 6.4, protein: 8.6, fat: 7.2, sugar: 1.0, gi: 52 },
  { extId: 'kfct-056', name: 'Mandazi (Kenyan Fried Doughnut)', localNames: ['mandazi', 'maandazi'], category: 'Bakery & Snacks', group: 'avoid', unit: 'piece', grams: 65, measure: '1 medium mandazi (65g)', kcal: 356, carbs: 50.8, fiber: 1.6, protein: 6.2, fat: 14.2, sugar: 11.5, gi: 76 },
  { extId: 'kfct-057', name: 'Mahamri (Coastal Coconut Fried Dough)', localNames: ['mahamri'], category: 'Bakery & Snacks', group: 'avoid', unit: 'piece', grams: 70, measure: '1 piece (70g)', kcal: 348, carbs: 48.5, fiber: 1.9, protein: 6.0, fat: 14.5, sugar: 12.0, gi: 75 },
  { extId: 'kfct-058', name: 'White Rice (Steamed)', localNames: ['wali', 'mchele'], category: 'Grains & Staples', group: 'avoid', unit: 'cup', grams: 160, measure: '1 cup cooked (160g)', kcal: 130, carbs: 28.2, fiber: 0.4, protein: 2.7, fat: 0.3, sugar: 0.1, gi: 73 },
  { extId: 'kfct-059', name: 'Brown Rice (Steamed)', localNames: ['brown rice', 'wali wa kahawia'], category: 'Grains & Staples', group: 'moderate_limit', unit: 'cup', grams: 160, measure: '1 cup cooked (160g)', kcal: 112, carbs: 23.5, fiber: 1.8, protein: 2.6, fat: 0.9, sugar: 0.4, gi: 55 },
  { extId: 'kfct-060', name: 'Basmati Rice (Steamed)', localNames: ['basmati', 'pishori rice'], category: 'Grains & Staples', group: 'moderate_limit', unit: 'cup', grams: 160, measure: '1 cup cooked (160g)', kcal: 121, carbs: 25.2, fiber: 0.7, protein: 3.1, fat: 0.4, sugar: 0.1, gi: 58 },
  { extId: 'kfct-061', name: 'Beef Pilau (Spiced Kenyan Rice with Beef)', localNames: ['pilau', 'beef pilau'], category: 'Mixed Dishes', group: 'avoid', unit: 'cup', grams: 220, measure: '1 plate serving (220g)', kcal: 185, carbs: 24.5, fiber: 1.2, protein: 7.8, fat: 6.2, sugar: 1.0, gi: 66 },
  { extId: 'kfct-062', name: 'Chicken Biryani (Kenyan Coastal)', localNames: ['biryani'], category: 'Mixed Dishes', group: 'avoid', unit: 'cup', grams: 240, measure: '1 plate serving (240g)', kcal: 192, carbs: 23.0, fiber: 1.3, protein: 9.2, fat: 6.8, sugar: 1.5, gi: 64 },
  { extId: 'kfct-063', name: 'Rolled Oats Porridge (Cooked in Water)', localNames: ['oats', 'uji wa oats'], category: 'Grains & Staples', group: 'moderate_limit', unit: 'cup', grams: 220, measure: '1 cup cooked (220g)', kcal: 71, carbs: 12.0, fiber: 1.7, protein: 2.5, fat: 1.5, sugar: 0.3, gi: 55 },
  { extId: 'kfct-064', name: 'Mahindi Choma (Roasted Maize on the Cob)', localNames: ['mahindi choma', 'roasted corn'], category: 'Grains & Staples', group: 'moderate_limit', unit: 'cob', grams: 140, measure: '1 medium cob kernels (140g)', kcal: 110, carbs: 24.0, fiber: 2.8, protein: 3.4, fat: 1.4, sugar: 3.2, gi: 55 },
  { extId: 'kfct-065', name: 'Boiled Maize (Mahindi ya Kuchemsha)', localNames: ['mahindi ya kuchemsha'], category: 'Grains & Staples', group: 'moderate_limit', unit: 'cob', grams: 140, measure: '1 medium cob kernels (140g)', kcal: 96, carbs: 21.0, fiber: 2.4, protein: 3.4, fat: 1.5, sugar: 4.5, gi: 52 },
  { extId: 'kfct-066', name: 'White Bread (Sliced Loaf)', localNames: ['mkate mweupe', 'white bread'], category: 'Bakery & Snacks', group: 'avoid', unit: 'slices', grams: 60, measure: '2 slices (60g)', kcal: 265, carbs: 49.4, fiber: 2.7, protein: 8.9, fat: 3.2, sugar: 5.0, gi: 75 },
  { extId: 'kfct-067', name: 'Wholemeal Brown Bread', localNames: ['mkate wa brown'], category: 'Bakery & Snacks', group: 'moderate_limit', unit: 'slices', grams: 65, measure: '2 slices (65g)', kcal: 247, carbs: 41.3, fiber: 6.8, protein: 12.5, fat: 3.4, sugar: 4.3, gi: 54 },
  { extId: 'kfct-068', name: 'Beef Samosa (Sambusa, Deep Fried)', localNames: ['samosa', 'sambusa'], category: 'Bakery & Snacks', group: 'avoid', unit: 'piece', grams: 60, measure: '1 medium samosa (60g)', kcal: 295, carbs: 28.0, fiber: 2.0, protein: 10.5, fat: 15.6, sugar: 1.4, gi: 65 },
  { extId: 'kfct-069', name: 'Ndengu Samosa (Vegetable/Lentil Samosa)', localNames: ['sambusa ya ndengu'], category: 'Bakery & Snacks', group: 'avoid', unit: 'piece', grams: 55, measure: '1 piece (55g)', kcal: 262, carbs: 32.0, fiber: 3.2, protein: 7.4, fat: 11.5, sugar: 1.2, gi: 60 },
  { extId: 'kfct-070', name: 'Cauliflower Rice (Steamed)', localNames: ['cauli rice'], category: 'Vegetables', group: 'approved', unit: 'cup', grams: 150, measure: '1 cup cooked (150g)', kcal: 28, carbs: 4.8, fiber: 2.2, protein: 2.0, fat: 0.4, sugar: 1.8, gi: 15 },
  { extId: 'kfct-071', name: 'Quinoa (Cooked)', localNames: ['quinoa'], category: 'Grains & Staples', group: 'moderate_limit', unit: 'cup', grams: 150, measure: '1 cup cooked (150g)', kcal: 120, carbs: 21.3, fiber: 2.8, protein: 4.4, fat: 1.9, sugar: 0.9, gi: 53 },
  { extId: 'kfct-072', name: 'Almond Flour Roti / Low-Carb Flatbread', localNames: ['low carb chapati'], category: 'Bakery & Snacks', group: 'approved', unit: 'piece', grams: 60, measure: '1 flatbread (60g)', kcal: 310, carbs: 11.5, fiber: 6.5, protein: 12.0, fat: 24.5, sugar: 2.0, gi: 20 },
  { extId: 'kfct-073', name: 'Bhajia (Potato Fritters)', localNames: ['bhajia', 'bajia'], category: 'Bakery & Snacks', group: 'avoid', unit: 'serving', grams: 120, measure: '1 small plate (120g)', kcal: 255, carbs: 30.0, fiber: 2.6, protein: 4.2, fat: 13.0, sugar: 1.1, gi: 70 },
  { extId: 'kfct-074', name: 'Viazi Karai (Spiced Battered Potatoes)', localNames: ['viazi karai'], category: 'Tubers & Roots', group: 'avoid', unit: 'serving', grams: 150, measure: '1 small plate (150g)', kcal: 240, carbs: 32.0, fiber: 2.4, protein: 3.6, fat: 10.8, sugar: 1.0, gi: 74 },
  { extId: 'kfct-075', name: 'Spaghetti / Pasta (Boiled)', localNames: ['spaghetti', 'tambuu'], category: 'Grains & Staples', group: 'avoid', unit: 'cup', grams: 150, measure: '1 cup cooked (150g)', kcal: 158, carbs: 30.9, fiber: 1.8, protein: 5.8, fat: 0.9, sugar: 0.6, gi: 58 },
  { extId: 'kfct-076', name: 'Yam (Nduma/Kikuyu Yam, Boiled)', localNames: ['ikwa', 'kikuyu yam'], category: 'Tubers & Roots', group: 'moderate_limit', unit: 'pieces', grams: 150, measure: '2 slices (150g)', kcal: 116, carbs: 27.5, fiber: 3.9, protein: 1.5, fat: 0.1, sugar: 0.5, gi: 51 },
  { extId: 'kfct-077', name: 'Coconut Rice (Wali wa Nazi)', localNames: ['wali wa nazi'], category: 'Mixed Dishes', group: 'avoid', unit: 'cup', grams: 180, measure: '1 cup cooked (180g)', kcal: 174, carbs: 26.8, fiber: 0.9, protein: 2.9, fat: 6.1, sugar: 0.8, gi: 68 },
  { extId: 'kfct-078', name: 'Muthokoi (Dehulled Maize & Beans Stew)', localNames: ['muthokoi'], category: 'Mixed Dishes', group: 'moderate_limit', unit: 'cup', grams: 200, measure: '1 cup (200g)', kcal: 132, carbs: 24.0, fiber: 4.5, protein: 5.8, fat: 1.1, sugar: 0.9, gi: 52 },
  { extId: 'kfct-079', name: 'Weetabix / Wheat Biscuits', localNames: ['weetabix'], category: 'Grains & Staples', group: 'avoid', unit: 'biscuits', grams: 38, measure: '2 biscuits (38g)', kcal: 362, carbs: 69.0, fiber: 10.0, protein: 12.0, fat: 2.0, sugar: 4.2, gi: 74 },
  { extId: 'kfct-080', name: 'Cornflakes (Breakfast Cereal)', localNames: ['cornflakes'], category: 'Grains & Staples', group: 'avoid', unit: 'cup', grams: 35, measure: '1 cup (35g)', kcal: 378, carbs: 84.0, fiber: 3.0, protein: 7.0, fat: 0.9, sugar: 8.5, gi: 81 },

  // === LEGUMES & PULSES ===
  { extId: 'kfct-081', name: 'Ndengu (Green Grams / Mung Beans, Boiled)', localNames: ['ndengu', 'pojoh', 'green grams'], category: 'Legumes & Pulses', group: 'moderate_limit', unit: 'cup', grams: 180, measure: '1 cup cooked (180g)', kcal: 105, carbs: 19.2, fiber: 7.6, protein: 7.0, fat: 0.4, sugar: 2.0, gi: 31 },
  { extId: 'kfct-082', name: 'Ndengu Stew (Coconut Green Grams)', localNames: ['ndengu ya nazi'], category: 'Legumes & Pulses', group: 'moderate_limit', unit: 'cup', grams: 200, measure: '1 cup stew (200g)', kcal: 134, carbs: 17.5, fiber: 6.4, protein: 6.2, fat: 4.5, sugar: 2.1, gi: 35 },
  { extId: 'kfct-083', name: 'Cowpeas (Kunde Seeds, Boiled)', localNames: ['kunde', 'black-eyed peas'], category: 'Legumes & Pulses', group: 'moderate_limit', unit: 'cup', grams: 170, measure: '1 cup cooked (170g)', kcal: 116, carbs: 20.8, fiber: 6.5, protein: 7.7, fat: 0.5, sugar: 3.3, gi: 42 },
  { extId: 'kfct-084', name: 'Njahi (Black Lablab Beans, Boiled)', localNames: ['njahi', 'hyacinth beans'], category: 'Legumes & Pulses', group: 'moderate_limit', unit: 'cup', grams: 180, measure: '1 cup cooked (180g)', kcal: 117, carbs: 20.1, fiber: 6.9, protein: 8.2, fat: 0.6, sugar: 1.5, gi: 34 },
  { extId: 'kfct-085', name: 'Maharagwe (Red Kidney Beans, Boiled)', localNames: ['maharagwe', 'mboco', 'beans'], category: 'Legumes & Pulses', group: 'moderate_limit', unit: 'cup', grams: 180, measure: '1 cup cooked (180g)', kcal: 127, carbs: 22.8, fiber: 6.4, protein: 8.7, fat: 0.5, sugar: 0.3, gi: 29 },
  { extId: 'kfct-086', name: 'Maharagwe ya Nazi (Coconut Kidney Bean Stew)', localNames: ['maharagwe ya nazi'], category: 'Legumes & Pulses', group: 'moderate_limit', unit: 'cup', grams: 200, measure: '1 cup stew (200g)', kcal: 148, carbs: 18.5, fiber: 5.5, protein: 7.2, fat: 5.1, sugar: 1.4, gi: 32 },
  { extId: 'kfct-087', name: 'Kamande (Brown Lentils, Stewed)', localNames: ['kamande', 'lentils'], category: 'Legumes & Pulses', group: 'moderate_limit', unit: 'cup', grams: 190, measure: '1 cup cooked (190g)', kcal: 116, carbs: 20.1, fiber: 7.9, protein: 9.0, fat: 0.4, sugar: 1.8, gi: 29 },
  { extId: 'kfct-088', name: 'Chickpeas (Dengu, Boiled)', localNames: ['dengu', 'chickpeas'], category: 'Legumes & Pulses', group: 'moderate_limit', unit: 'cup', grams: 165, measure: '1 cup cooked (165g)', kcal: 164, carbs: 27.4, fiber: 7.6, protein: 8.9, fat: 2.6, sugar: 4.8, gi: 28 },
  { extId: 'kfct-089', name: 'Pigeon Peas (Mbaazi, Boiled)', localNames: ['mbaazi'], category: 'Legumes & Pulses', group: 'moderate_limit', unit: 'cup', grams: 170, measure: '1 cup cooked (170g)', kcal: 121, carbs: 23.2, fiber: 6.7, protein: 6.8, fat: 0.4, sugar: 1.9, gi: 35 },
  { extId: 'kfct-090', name: 'Yellow Beans (Njugu / Rosecoco, Boiled)', localNames: ['rosecoco', 'yellow beans'], category: 'Legumes & Pulses', group: 'moderate_limit', unit: 'cup', grams: 180, measure: '1 cup cooked (180g)', kcal: 132, carbs: 23.0, fiber: 6.8, protein: 8.5, fat: 0.5, sugar: 0.8, gi: 32 },
  { extId: 'kfct-091', name: 'Soybeans (Boiled)', localNames: ['soya', 'soybeans'], category: 'Legumes & Pulses', group: 'approved', unit: 'cup', grams: 170, measure: '1 cup cooked (170g)', kcal: 173, carbs: 9.9, fiber: 6.0, protein: 16.6, fat: 9.0, sugar: 3.0, gi: 18 },
  { extId: 'kfct-092', name: 'Tofu (Firm, Plain)', localNames: ['tofu'], category: 'Legumes & Pulses', group: 'approved', unit: 'block', grams: 125, measure: '0.5 cup cubed (125g)', kcal: 144, carbs: 2.8, fiber: 2.3, protein: 17.3, fat: 8.7, sugar: 0.7, gi: 15 },
  { extId: 'kfct-093', name: 'Hummus (Chickpea Tahini Dip)', localNames: ['hummus'], category: 'Legumes & Pulses', group: 'moderate_limit', unit: 'tbsp', grams: 60, measure: '4 tbsp (60g)', kcal: 166, carbs: 14.3, fiber: 6.0, protein: 7.9, fat: 9.6, sugar: 0.3, gi: 15 },

  // === KENYAN FISH, POULTRY, MEATS & EGGS ===
  { extId: 'kfct-094', name: 'Omena (Silver Cyprinid, Dried & Pan-Fried)', localNames: ['omena', 'dagaa', 'mukene'], category: 'Fish & Seafood', group: 'approved', unit: 'cup', grams: 60, measure: '0.5 cup cooked (60g)', kcal: 332, carbs: 0.0, fiber: 0.0, protein: 58.0, fat: 11.2, sugar: 0.0, gi: 0 },
  { extId: 'kfct-095', name: 'Omena Stew (With Tomatoes & Onions)', localNames: ['omena stew'], category: 'Fish & Seafood', group: 'approved', unit: 'cup', grams: 130, measure: '0.75 cup stew (130g)', kcal: 185, carbs: 3.5, fiber: 0.9, protein: 24.5, fat: 8.2, sugar: 1.8, gi: 0 },
  { extId: 'kfct-096', name: 'Tilapia (Ngege, Grilled/Baked)', localNames: ['tilapia', 'ngege', 'samaki'], category: 'Fish & Seafood', group: 'approved', unit: 'fillet', grams: 180, measure: '1 whole medium fillet (180g)', kcal: 128, carbs: 0.0, fiber: 0.0, protein: 26.2, fat: 2.7, sugar: 0.0, gi: 0 },
  { extId: 'kfct-097', name: 'Tilapia (Whole Fried, Kenyan Style)', localNames: ['samaki wa kukaanga', 'fried tilapia'], category: 'Fish & Seafood', group: 'approved', unit: 'fish', grams: 220, measure: '1 small whole fish edible portion (220g)', kcal: 196, carbs: 1.5, fiber: 0.0, protein: 24.8, fat: 10.2, sugar: 0.0, gi: 0 },
  { extId: 'kfct-098', name: 'Nile Perch (Mbuta, Grilled/Pan-Seared)', localNames: ['mbuta', 'nile perch'], category: 'Fish & Seafood', group: 'approved', unit: 'fillet', grams: 180, measure: '1 fillet (180g)', kcal: 132, carbs: 0.0, fiber: 0.0, protein: 24.5, fat: 3.5, sugar: 0.0, gi: 0 },
  { extId: 'kfct-099', name: 'Fish Curry (Coastal Coconut Samaki)', localNames: ['mchuzi wa samaki'], category: 'Fish & Seafood', group: 'approved', unit: 'serving', grams: 200, measure: '1 bowl (200g)', kcal: 162, carbs: 3.8, fiber: 0.8, protein: 19.0, fat: 8.1, sugar: 1.4, gi: 10 },
  { extId: 'kfct-100', name: 'Catfish (Kamongo, Stewed)', localNames: ['kamongo', 'mumi'], category: 'Fish & Seafood', group: 'approved', unit: 'serving', grams: 170, measure: '1 piece (170g)', kcal: 145, carbs: 1.2, fiber: 0.2, protein: 21.0, fat: 6.2, sugar: 0.5, gi: 0 },
  { extId: 'kfct-101', name: 'Mackerel / Salmon (Grilled)', localNames: ['salmon', 'mackerel'], category: 'Fish & Seafood', group: 'approved', unit: 'fillet', grams: 150, measure: '1 fillet (150g)', kcal: 208, carbs: 0.0, fiber: 0.0, protein: 20.4, fat: 13.4, sugar: 0.0, gi: 0 },
  { extId: 'kfct-102', name: 'Sardines (Canned in Oil, Drained)', localNames: ['sardines'], category: 'Fish & Seafood', group: 'approved', unit: 'can', grams: 90, measure: '1 small tin drained (90g)', kcal: 208, carbs: 0.0, fiber: 0.0, protein: 24.6, fat: 11.5, sugar: 0.0, gi: 0 },
  { extId: 'kfct-103', name: 'Tuna (Canned in Water/Brine)', localNames: ['tuna'], category: 'Fish & Seafood', group: 'approved', unit: 'can', grams: 120, measure: '1 tin drained (120g)', kcal: 116, carbs: 0.0, fiber: 0.0, protein: 25.5, fat: 0.8, sugar: 0.0, gi: 0 },
  { extId: 'kfct-104', name: 'Prawns / Shrimp (Grilled)', localNames: ['kamba', 'prawns'], category: 'Fish & Seafood', group: 'approved', unit: 'serving', grams: 120, measure: '10 medium prawns (120g)', kcal: 99, carbs: 0.2, fiber: 0.0, protein: 24.0, fat: 0.3, sugar: 0.0, gi: 0 },
  { extId: 'kfct-105', name: 'Nyama Choma (Grilled Beef, Medium Fat)', localNames: ['nyama choma', 'choma'], category: 'Meat & Poultry', group: 'approved', unit: 'portion', grams: 150, measure: '150g portion', kcal: 250, carbs: 0.0, fiber: 0.0, protein: 26.5, fat: 15.5, sugar: 0.0, gi: 0 },
  { extId: 'kfct-106', name: 'Mbuzi Choma (Grilled Goat Meat)', localNames: ['mbuzi choma', 'nyama ya mbuzi'], category: 'Meat & Poultry', group: 'approved', unit: 'portion', grams: 150, measure: '150g portion', kcal: 143, carbs: 0.0, fiber: 0.0, protein: 27.1, fat: 3.0, sugar: 0.0, gi: 0 },
  { extId: 'kfct-107', name: 'Beef Stew (Kenyan Wet Fry / Karanga)', localNames: ['beef wet fry', 'mchuzi wa nyama'], category: 'Meat & Poultry', group: 'approved', unit: 'cup', grams: 180, measure: '1 cup stew (180g)', kcal: 188, carbs: 3.2, fiber: 0.7, protein: 20.5, fat: 10.2, sugar: 1.5, gi: 10 },
  { extId: 'kfct-108', name: 'Minced Beef (Lean, Cooked)', localNames: ['nyama ya kusaga'], category: 'Meat & Poultry', group: 'approved', unit: 'cup', grams: 140, measure: '1 cup cooked (140g)', kcal: 215, carbs: 0.0, fiber: 0.0, protein: 25.0, fat: 12.0, sugar: 0.0, gi: 0 },
  { extId: 'kfct-109', name: 'Matumbo (Beef Tripe Stew)', localNames: ['matumbo', 'tripe'], category: 'Meat & Poultry', group: 'approved', unit: 'cup', grams: 180, measure: '1 cup stew (180g)', kcal: 132, carbs: 2.1, fiber: 0.5, protein: 16.5, fat: 6.2, sugar: 0.9, gi: 0 },
  { extId: 'kfct-110', name: 'Beef Liver (Pan-Fried with Onions)', localNames: ['maini', 'liver'], category: 'Meat & Poultry', group: 'approved', unit: 'portion', grams: 130, measure: '130g portion', kcal: 191, carbs: 5.1, fiber: 0.2, protein: 26.5, fat: 6.8, sugar: 0.8, gi: 0 },
  { extId: 'kfct-111', name: 'Chicken Breast (Grilled, Skinless)', localNames: ['kuku', 'chicken breast'], category: 'Meat & Poultry', group: 'approved', unit: 'piece', grams: 150, measure: '1 medium breast (150g)', kcal: 165, carbs: 0.0, fiber: 0.0, protein: 31.0, fat: 3.6, sugar: 0.0, gi: 0 },
  { extId: 'kfct-112', name: 'Kuku Kienyeji (Local Chicken Stew)', localNames: ['kuku kienyeji', 'mchuzi wa kuku'], category: 'Meat & Poultry', group: 'approved', unit: 'serving', grams: 180, measure: '1 bowl with 2 pieces (180g)', kcal: 195, carbs: 2.5, fiber: 0.6, protein: 23.0, fat: 10.1, sugar: 1.2, gi: 0 },
  { extId: 'kfct-113', name: 'Chicken Thigh (Roasted with Skin)', localNames: ['chicken thigh'], category: 'Meat & Poultry', group: 'approved', unit: 'piece', grams: 130, measure: '1 thigh (130g)', kcal: 232, carbs: 0.0, fiber: 0.0, protein: 24.8, fat: 14.2, sugar: 0.0, gi: 0 },
  { extId: 'kfct-114', name: 'Pork Chops (Pan-Grilled)', localNames: ['nguruwe', 'pork'], category: 'Meat & Poultry', group: 'approved', unit: 'chop', grams: 150, measure: '1 chop (150g)', kcal: 231, carbs: 0.0, fiber: 0.0, protein: 26.0, fat: 13.5, sugar: 0.0, gi: 0 },
  { extId: 'kfct-115', name: 'Mutton / Lamb Chops (Grilled)', localNames: ['kondoo', 'lamb'], category: 'Meat & Poultry', group: 'approved', unit: 'chops', grams: 140, measure: '2 chops (140g)', kcal: 258, carbs: 0.0, fiber: 0.0, protein: 25.0, fat: 17.0, sugar: 0.0, gi: 0 },
  { extId: 'kfct-116', name: 'Beef Sausages / Smokies (Pan-Fried)', localNames: ['smokies', 'sausage'], category: 'Meat & Poultry', group: 'moderate_limit', unit: 'pieces', grams: 90, measure: '2 sausages (90g)', kcal: 290, carbs: 5.5, fiber: 0.3, protein: 12.5, fat: 24.0, sugar: 1.0, gi: 15 },
  { extId: 'kfct-117', name: 'Boiled Egg (Mayai ya Kuchemsha)', localNames: ['mayai', 'boiled egg', 'egg'], category: 'Eggs', group: 'approved', unit: 'eggs', grams: 100, measure: '2 large eggs (100g)', kcal: 155, carbs: 1.1, fiber: 0.0, protein: 12.6, fat: 10.6, sugar: 1.1, gi: 0 },
  { extId: 'kfct-118', name: 'Fried Egg (Sunny Side Up)', localNames: ['mayai ya kukaanga'], category: 'Eggs', group: 'approved', unit: 'eggs', grams: 100, measure: '2 large eggs (100g)', kcal: 196, carbs: 0.8, fiber: 0.0, protein: 13.6, fat: 14.8, sugar: 0.4, gi: 0 },
  { extId: 'kfct-119', name: 'Kenyan Spanish Omelette (With Tomatoes, Onion & Hoho)', localNames: ['omelette', 'mayai'], category: 'Eggs', group: 'approved', unit: 'serving', grams: 160, measure: '2-egg veggie omelette (160g)', kcal: 154, carbs: 2.8, fiber: 0.6, protein: 10.5, fat: 11.2, sugar: 1.4, gi: 5 },
  { extId: 'kfct-120', name: 'Scrambled Eggs (With Butter)', localNames: ['scrambled eggs'], category: 'Eggs', group: 'approved', unit: 'serving', grams: 120, measure: '2 large eggs (120g)', kcal: 175, carbs: 1.5, fiber: 0.0, protein: 11.2, fat: 13.6, sugar: 1.2, gi: 0 },
  { extId: 'kfct-121', name: 'Turkey Breast (Roasted)', localNames: ['turkey'], category: 'Meat & Poultry', group: 'approved', unit: 'portion', grams: 130, measure: '130g portion', kcal: 147, carbs: 0.0, fiber: 0.0, protein: 30.0, fat: 2.1, sugar: 0.0, gi: 0 },
  { extId: 'kfct-122', name: 'Duck Breast (Roasted)', localNames: ['bata'], category: 'Meat & Poultry', group: 'approved', unit: 'portion', grams: 130, measure: '130g portion', kcal: 201, carbs: 0.0, fiber: 0.0, protein: 23.5, fat: 11.2, sugar: 0.0, gi: 0 },

  // === DAIRY & FERMENTED KENYAN DAIRY ===
  { extId: 'kfct-123', name: 'Mursik (Traditional Fermented Milk)', localNames: ['mursik', 'maziwa lala'], category: 'Dairy & Fermented', group: 'approved', unit: 'cup', grams: 240, measure: '1 glass (240g)', kcal: 66, carbs: 4.5, fiber: 0.0, protein: 3.6, fat: 3.7, sugar: 4.2, gi: 28 },
  { extId: 'kfct-124', name: 'Mala (Kenyan Cultured Buttermilk, Plain)', localNames: ['mala', 'lala'], category: 'Dairy & Fermented', group: 'approved', unit: 'cup', grams: 240, measure: '1 glass (240g)', kcal: 62, carbs: 4.7, fiber: 0.0, protein: 3.4, fat: 3.3, sugar: 4.5, gi: 30 },
  { extId: 'kfct-125', name: 'Whole Cow Milk (Fresh Pasteurized)', localNames: ['maziwa', 'whole milk'], category: 'Dairy & Fermented', group: 'moderate_limit', unit: 'cup', grams: 240, measure: '1 glass (240g)', kcal: 61, carbs: 4.8, fiber: 0.0, protein: 3.2, fat: 3.3, sugar: 5.0, gi: 39, barcode: '6161100140010' },
  { extId: 'kfct-126', name: 'Skim Milk', localNames: ['skim milk'], category: 'Dairy & Fermented', group: 'moderate_limit', unit: 'cup', grams: 240, measure: '1 glass (240g)', kcal: 34, carbs: 5.0, fiber: 0.0, protein: 3.4, fat: 0.1, sugar: 5.1, gi: 32 },
  { extId: 'kfct-127', name: 'Plain Greek Yogurt (Full Fat, Unsweetened)', localNames: ['greek yogurt'], category: 'Dairy & Fermented', group: 'approved', unit: 'cup', grams: 170, measure: '0.75 cup (170g)', kcal: 97, carbs: 3.9, fiber: 0.0, protein: 9.0, fat: 5.0, sugar: 3.5, gi: 12 },
  { extId: 'kfct-128', name: 'Natural Plain Yogurt (Unsweetened)', localNames: ['maziwa mgando', 'plain yogurt'], category: 'Dairy & Fermented', group: 'approved', unit: 'cup', grams: 180, measure: '0.75 cup (180g)', kcal: 61, carbs: 4.7, fiber: 0.0, protein: 3.5, fat: 3.3, sugar: 4.7, gi: 25 },
  { extId: 'kfct-129', name: 'Sweetened Flavored Yogurt', localNames: ['fruit yogurt'], category: 'Dairy & Fermented', group: 'avoid', unit: 'cup', grams: 150, measure: '1 small tub (150g)', kcal: 105, carbs: 16.5, fiber: 0.0, protein: 3.8, fat: 2.5, sugar: 14.2, gi: 62 },
  { extId: 'kfct-130', name: 'Cheddar Cheese', localNames: ['cheddar', 'jibini'], category: 'Dairy & Fermented', group: 'approved', unit: 'slices', grams: 30, measure: '2 thin slices (30g)', kcal: 403, carbs: 1.3, fiber: 0.0, protein: 24.9, fat: 33.1, sugar: 0.5, gi: 0 },
  { extId: 'kfct-131', name: 'Feta Cheese', localNames: ['feta'], category: 'Dairy & Fermented', group: 'approved', unit: 'tbsp', grams: 40, measure: '0.25 cup crumbled (40g)', kcal: 264, carbs: 4.1, fiber: 0.0, protein: 14.2, fat: 21.3, sugar: 4.1, gi: 0 },
  { extId: 'kfct-132', name: 'Mozzarella Cheese', localNames: ['mozzarella'], category: 'Dairy & Fermented', group: 'approved', unit: 'slice', grams: 30, measure: '30g serving', kcal: 280, carbs: 2.2, fiber: 0.0, protein: 22.2, fat: 19.5, sugar: 1.0, gi: 0 },
  { extId: 'kfct-133', name: 'Paneer (Fresh Indian-Kenyan Cottage Cheese)', localNames: ['paneer'], category: 'Dairy & Fermented', group: 'approved', unit: 'cubes', grams: 80, measure: '0.5 cup cubes (80g)', kcal: 265, carbs: 1.2, fiber: 0.0, protein: 18.3, fat: 20.8, sugar: 1.0, gi: 0 },
  { extId: 'kfct-134', name: 'Heavy Cream / Double Cream', localNames: ['heavy cream'], category: 'Dairy & Fermented', group: 'approved', unit: 'tbsp', grams: 30, measure: '2 tbsp (30g)', kcal: 340, carbs: 2.8, fiber: 0.0, protein: 2.1, fat: 36.1, sugar: 2.8, gi: 0 },

  // === HEALTHY FATS, OILS, NUTS & SEEDS ===
  { extId: 'kfct-135', name: 'Avocado (Parachichi, Fresh Hass)', localNames: ['parachichi', 'avocado'], category: 'Fats & Oils', group: 'approved', unit: 'half', grams: 80, measure: '0.5 medium avocado (80g)', kcal: 160, carbs: 8.5, fiber: 6.7, protein: 2.0, fat: 14.7, sugar: 0.7, gi: 10 },
  { extId: 'kfct-136', name: 'Fresh Coconut Meat (Nazi)', localNames: ['nazi', 'coconut'], category: 'Fats & Oils', group: 'approved', unit: 'piece', grams: 45, measure: '1 piece 2x2 inch (45g)', kcal: 354, carbs: 15.2, fiber: 9.0, protein: 3.3, fat: 33.5, sugar: 6.2, gi: 20 },
  { extId: 'kfct-137', name: 'Coconut Milk (Tui la Nazi, Full Fat)', localNames: ['tui la nazi', 'coconut milk'], category: 'Fats & Oils', group: 'approved', unit: 'cup', grams: 120, measure: '0.5 cup (120g)', kcal: 197, carbs: 2.8, fiber: 0.0, protein: 2.0, fat: 21.3, sugar: 2.0, gi: 15 },
  { extId: 'kfct-138', name: 'Extra Virgin Olive Oil', localNames: ['olive oil', 'mafuta ya zeituni'], category: 'Fats & Oils', group: 'approved', unit: 'tbsp', grams: 14, measure: '1 tbsp (14g)', kcal: 884, carbs: 0.0, fiber: 0.0, protein: 0.0, fat: 100.0, sugar: 0.0, gi: 0 },
  { extId: 'kfct-139', name: 'Virgin Coconut Oil', localNames: ['coconut oil', 'mafuta ya nazi'], category: 'Fats & Oils', group: 'approved', unit: 'tbsp', grams: 14, measure: '1 tbsp (14g)', kcal: 892, carbs: 0.0, fiber: 0.0, protein: 0.0, fat: 99.1, sugar: 0.0, gi: 0 },
  { extId: 'kfct-140', name: 'Salted Butter', localNames: ['siagi', 'butter'], category: 'Fats & Oils', group: 'approved', unit: 'tbsp', grams: 14, measure: '1 tbsp (14g)', kcal: 717, carbs: 0.1, fiber: 0.0, protein: 0.9, fat: 81.1, sugar: 0.1, gi: 0 },
  { extId: 'kfct-141', name: 'Clarified Butter / Ghee (Samli)', localNames: ['samli', 'ghee'], category: 'Fats & Oils', group: 'approved', unit: 'tbsp', grams: 14, measure: '1 tbsp (14g)', kcal: 876, carbs: 0.0, fiber: 0.0, protein: 0.0, fat: 99.5, sugar: 0.0, gi: 0 },
  { extId: 'kfct-142', name: 'Vegetable / Sunflower Cooking Oil', localNames: ['mafuta', 'cooking oil'], category: 'Fats & Oils', group: 'moderate_limit', unit: 'tbsp', grams: 14, measure: '1 tbsp (14g)', kcal: 884, carbs: 0.0, fiber: 0.0, protein: 0.0, fat: 100.0, sugar: 0.0, gi: 0 },
  { extId: 'kfct-143', name: 'Macadamia Nuts (Kenyan, Roasted Unsalted)', localNames: ['macadamia'], category: 'Nuts & Seeds', group: 'approved', unit: 'handful', grams: 30, measure: '10-12 nuts (30g)', kcal: 718, carbs: 13.8, fiber: 8.6, protein: 7.9, fat: 75.8, sugar: 4.6, gi: 10, barcode: '6164001122001' },
  { extId: 'kfct-144', name: 'Groundnuts / Peanuts (Njugu Karanga, Roasted)', localNames: ['njugu karanga', 'peanuts'], category: 'Nuts & Seeds', group: 'approved', unit: 'handful', grams: 30, measure: '1 small handful (30g)', kcal: 567, carbs: 16.1, fiber: 8.5, protein: 25.8, fat: 49.2, sugar: 4.7, gi: 14 },
  { extId: 'kfct-145', name: 'Boiled Groundnuts (Njugu za Kuchemsha)', localNames: ['njugu za kuchemsha'], category: 'Nuts & Seeds', group: 'approved', unit: 'cup', grams: 60, measure: '0.5 cup (60g)', kcal: 318, carbs: 21.3, fiber: 8.8, protein: 13.5, fat: 22.0, sugar: 2.5, gi: 14 },
  { extId: 'kfct-146', name: 'Cashew Nuts (Korosho, Roasted)', localNames: ['korosho', 'cashews'], category: 'Nuts & Seeds', group: 'moderate_limit', unit: 'handful', grams: 30, measure: '18 nuts (30g)', kcal: 553, carbs: 30.2, fiber: 3.3, protein: 18.2, fat: 43.9, sugar: 5.9, gi: 22 },
  { extId: 'kfct-147', name: 'Almonds (Raw/Roasted)', localNames: ['almonds'], category: 'Nuts & Seeds', group: 'approved', unit: 'handful', grams: 30, measure: '23 almonds (30g)', kcal: 579, carbs: 21.6, fiber: 12.5, protein: 21.2, fat: 49.9, sugar: 4.4, gi: 0 },
  { extId: 'kfct-148', name: 'Walnuts (Halves)', localNames: ['walnuts'], category: 'Nuts & Seeds', group: 'approved', unit: 'handful', grams: 30, measure: '14 halves (30g)', kcal: 654, carbs: 13.7, fiber: 6.7, protein: 15.2, fat: 65.2, sugar: 2.6, gi: 15 },
  { extId: 'kfct-149', name: 'Chia Seeds', localNames: ['chia seeds'], category: 'Nuts & Seeds', group: 'approved', unit: 'tbsp', grams: 15, measure: '1 tbsp (15g)', kcal: 486, carbs: 42.1, fiber: 34.4, protein: 16.5, fat: 30.7, sugar: 0.0, gi: 1 },
  { extId: 'kfct-150', name: 'Flaxseeds (Ground)', localNames: ['flaxseed', 'linseed'], category: 'Nuts & Seeds', group: 'approved', unit: 'tbsp', grams: 14, measure: '2 tbsp (14g)', kcal: 534, carbs: 28.9, fiber: 27.3, protein: 18.3, fat: 42.2, sugar: 1.6, gi: 1 },
  { extId: 'kfct-151', name: 'Pumpkin Seeds (Mbegu za Malenge)', localNames: ['mbegu za malenge', 'pepitas'], category: 'Nuts & Seeds', group: 'approved', unit: 'tbsp', grams: 30, measure: '2 tbsp (30g)', kcal: 559, carbs: 10.7, fiber: 6.0, protein: 30.2, fat: 49.1, sugar: 1.4, gi: 10 },
  { extId: 'kfct-152', name: 'Sesame Seeds (Simsim)', localNames: ['simsim', 'ufuta'], category: 'Nuts & Seeds', group: 'approved', unit: 'tbsp', grams: 20, measure: '2 tbsp (20g)', kcal: 573, carbs: 23.4, fiber: 11.8, protein: 17.7, fat: 49.7, sugar: 0.3, gi: 10 },
  { extId: 'kfct-153', name: 'Sunflower Seeds (Hulled)', localNames: ['sunflower seeds'], category: 'Nuts & Seeds', group: 'approved', unit: 'tbsp', grams: 30, measure: '2 tbsp (30g)', kcal: 584, carbs: 20.0, fiber: 8.6, protein: 20.8, fat: 51.5, sugar: 2.6, gi: 15 },
  { extId: 'kfct-154', name: 'Natural Peanut Butter (Unsweetened)', localNames: ['peanut butter'], category: 'Nuts & Seeds', group: 'approved', unit: 'tbsp', grams: 32, measure: '2 tbsp (32g)', kcal: 588, carbs: 20.0, fiber: 6.0, protein: 25.0, fat: 50.0, sugar: 5.0, gi: 14 },

  // === FRUITS (KENYAN & COMMON) ===
  { extId: 'kfct-155', name: 'Passion Fruit (Pulp & Seeds)', localNames: ['maracuya', 'passion'], category: 'Fruits', group: 'approved', unit: 'fruits', grams: 60, measure: '2 fruits pulp (60g)', kcal: 97, carbs: 23.4, fiber: 10.4, protein: 2.2, fat: 0.7, sugar: 11.2, gi: 30 },
  { extId: 'kfct-156', name: 'Guava (Pera, Fresh)', localNames: ['mapera', 'pera', 'guava'], category: 'Fruits', group: 'approved', unit: 'medium', grams: 90, measure: '1 medium guava (90g)', kcal: 68, carbs: 14.3, fiber: 5.4, protein: 2.6, fat: 1.0, sugar: 8.9, gi: 24 },
  { extId: 'kfct-157', name: 'Pawpaw / Papaya (Fresh Cubed)', localNames: ['papai', 'pawpaw'], category: 'Fruits', group: 'moderate_limit', unit: 'cup', grams: 145, measure: '1 cup cubed (145g)', kcal: 43, carbs: 10.8, fiber: 1.7, protein: 0.5, fat: 0.3, sugar: 7.8, gi: 59 },
  { extId: 'kfct-158', name: 'Watermelon (Fresh Cubed)', localNames: ['tikiti maji', 'watermelon'], category: 'Fruits', group: 'moderate_limit', unit: 'cup', grams: 150, measure: '1 cup cubed (150g)', kcal: 30, carbs: 7.6, fiber: 0.4, protein: 0.6, fat: 0.2, sugar: 6.2, gi: 72 },
  { extId: 'kfct-159', name: 'Mango (Embe, Ripe Fresh)', localNames: ['embe', 'mango'], category: 'Fruits', group: 'avoid', unit: 'cup', grams: 165, measure: '1 cup sliced (165g)', kcal: 60, carbs: 15.0, fiber: 1.6, protein: 0.8, fat: 0.4, sugar: 13.7, gi: 51 },
  { extId: 'kfct-160', name: 'Pineapple (Nanasi, Fresh)', localNames: ['nanasi', 'pineapple'], category: 'Fruits', group: 'avoid', unit: 'cup', grams: 165, measure: '1 cup chunks (165g)', kcal: 50, carbs: 13.1, fiber: 1.4, protein: 0.5, fat: 0.1, sugar: 9.9, gi: 59 },
  { extId: 'kfct-161', name: 'Ripe Banana (Ndizi Mbivu)', localNames: ['ndizi', 'banana'], category: 'Fruits', group: 'avoid', unit: 'medium', grams: 118, measure: '1 medium banana (118g)', kcal: 89, carbs: 22.8, fiber: 2.6, protein: 1.1, fat: 0.3, sugar: 12.2, gi: 51 },
  { extId: 'kfct-162', name: 'Strawberries (Fresh)', localNames: ['strawberries'], category: 'Fruits', group: 'approved', unit: 'cup', grams: 150, measure: '1 cup halves (150g)', kcal: 32, carbs: 7.7, fiber: 2.0, protein: 0.7, fat: 0.3, sugar: 4.9, gi: 40 },
  { extId: 'kfct-163', name: 'Blueberries (Fresh)', localNames: ['blueberries'], category: 'Fruits', group: 'moderate_limit', unit: 'cup', grams: 145, measure: '1 cup (145g)', kcal: 57, carbs: 14.5, fiber: 2.4, protein: 0.7, fat: 0.3, sugar: 10.0, gi: 53 },
  { extId: 'kfct-164', name: 'Orange (Chungwa, Fresh)', localNames: ['chungwa', 'orange'], category: 'Fruits', group: 'moderate_limit', unit: 'medium', grams: 130, measure: '1 medium orange (130g)', kcal: 47, carbs: 11.8, fiber: 2.4, protein: 0.9, fat: 0.1, sugar: 9.4, gi: 43 },
  { extId: 'kfct-165', name: 'Lemon (Ndimu, Fresh Juice)', localNames: ['ndimu', 'limau', 'lemon'], category: 'Fruits', group: 'approved', unit: 'tbsp', grams: 30, measure: '2 tbsp juice (30g)', kcal: 22, carbs: 6.9, fiber: 0.3, protein: 0.4, fat: 0.2, sugar: 2.5, gi: 20 },
  { extId: 'kfct-166', name: 'Apple (Fresh with Skin)', localNames: ['tufaha', 'apple'], category: 'Fruits', group: 'moderate_limit', unit: 'medium', grams: 180, measure: '1 medium apple (180g)', kcal: 52, carbs: 13.8, fiber: 2.4, protein: 0.3, fat: 0.2, sugar: 10.4, gi: 36 },
  { extId: 'kfct-167', name: 'Tree Tomato (Tamarillo)', localNames: ['tree tomato', 'tamarillo'], category: 'Fruits', group: 'approved', unit: 'fruits', grams: 100, measure: '2 medium fruits (100g)', kcal: 31, carbs: 7.4, fiber: 3.3, protein: 2.0, fat: 0.4, sugar: 4.0, gi: 30 },
  { extId: 'kfct-168', name: 'Thorn Melon / Kiwano', localNames: ['kiwano', 'thorn melon'], category: 'Fruits', group: 'approved', unit: 'fruit', grams: 120, measure: '1 medium fruit pulp (120g)', kcal: 44, carbs: 7.6, fiber: 3.0, protein: 1.8, fat: 1.3, sugar: 4.0, gi: 25 },
  { extId: 'kfct-169', name: 'Jackfruit (Fenesi, Fresh)', localNames: ['fenesi', 'jackfruit'], category: 'Fruits', group: 'avoid', unit: 'cup', grams: 165, measure: '1 cup bulbs (165g)', kcal: 95, carbs: 23.2, fiber: 1.5, protein: 1.7, fat: 0.6, sugar: 19.1, gi: 65 },
  { extId: 'kfct-170', name: 'Grapes (Red/Green)', localNames: ['zabibu'], category: 'Fruits', group: 'avoid', unit: 'cup', grams: 150, measure: '1 cup (150g)', kcal: 69, carbs: 18.1, fiber: 0.9, protein: 0.7, fat: 0.2, sugar: 15.5, gi: 59 },
  { extId: 'kfct-171', name: 'Dates (Dried)', localNames: ['tende', 'dates'], category: 'Fruits', group: 'avoid', unit: 'pieces', grams: 48, measure: '2 Medjool dates (48g)', kcal: 277, carbs: 75.0, fiber: 6.7, protein: 1.8, fat: 0.2, sugar: 66.5, gi: 62 },
  { extId: 'kfct-172', name: 'Raisins (Dried)', localNames: ['zabibu kavu'], category: 'Fruits', group: 'avoid', unit: 'tbsp', grams: 40, measure: '0.25 cup (40g)', kcal: 299, carbs: 79.2, fiber: 3.7, protein: 3.1, fat: 0.5, sugar: 59.2, gi: 64 },

  // === BEVERAGES, BROTHS & CONDIMENTS ===
  { extId: 'kfct-173', name: 'Kenyan Chai (Milk Tea, Unsweetened)', localNames: ['chai', 'chai ya maziwa'], category: 'Beverages', group: 'approved', unit: 'mug', grams: 240, measure: '1 mug (240ml)', kcal: 28, carbs: 2.2, fiber: 0.0, protein: 1.5, fat: 1.5, sugar: 2.1, gi: 20 },
  { extId: 'kfct-174', name: 'Kenyan Chai (Milk Tea with 2 tsp Sugar)', localNames: ['chai ya sukari'], category: 'Beverages', group: 'avoid', unit: 'mug', grams: 250, measure: '1 mug (250ml)', kcal: 46, carbs: 6.8, fiber: 0.0, protein: 1.4, fat: 1.4, sugar: 6.6, gi: 60 },
  { extId: 'kfct-175', name: 'Strungi (Black Tea, Unsweetened)', localNames: ['strungi', 'black tea'], category: 'Beverages', group: 'approved', unit: 'mug', grams: 240, measure: '1 mug (240ml)', kcal: 1, carbs: 0.3, fiber: 0.0, protein: 0.0, fat: 0.0, sugar: 0.0, gi: 0 },
  { extId: 'kfct-176', name: 'Dawa (Ginger Lemon Herbal Tea, No Sugar)', localNames: ['dawa', 'tangawizi tea'], category: 'Beverages', group: 'approved', unit: 'mug', grams: 240, measure: '1 mug (240ml)', kcal: 8, carbs: 1.8, fiber: 0.2, protein: 0.2, fat: 0.0, sugar: 0.4, gi: 5 },
  { extId: 'kfct-177', name: 'Black Coffee (Kahawa Tungu, Unsweetened)', localNames: ['kahawa', 'kahawa tungu', 'black coffee'], category: 'Beverages', group: 'approved', unit: 'mug', grams: 240, measure: '1 mug (240ml)', kcal: 2, carbs: 0.0, fiber: 0.0, protein: 0.3, fat: 0.0, sugar: 0.0, gi: 0 },
  { extId: 'kfct-178', name: 'Bulletproof / Butter Coffee (With Coconut Oil & Butter)', localNames: ['butter coffee'], category: 'Beverages', group: 'approved', unit: 'mug', grams: 250, measure: '1 mug (250ml)', kcal: 95, carbs: 0.0, fiber: 0.0, protein: 0.2, fat: 10.5, sugar: 0.0, gi: 0 },
  { extId: 'kfct-179', name: 'Beef Bone Broth (Supu ya Mifupa)', localNames: ['supu', 'bone broth', 'supu ya mifupa'], category: 'Beverages', group: 'approved', unit: 'mug', grams: 250, measure: '1 mug (250ml)', kcal: 36, carbs: 0.4, fiber: 0.0, protein: 4.5, fat: 1.8, sugar: 0.0, gi: 0 },
  { extId: 'kfct-180', name: 'Fresh Coconut Water (Madafu)', localNames: ['madafu', 'coconut water'], category: 'Beverages', group: 'moderate_limit', unit: 'glass', grams: 240, measure: '1 glass (240ml)', kcal: 19, carbs: 3.7, fiber: 1.1, protein: 0.7, fat: 0.2, sugar: 2.6, gi: 35 },
  { extId: 'kfct-181', name: 'Carbonated Cola Soda (Regular)', localNames: ['soda', 'cola'], category: 'Beverages', group: 'avoid', unit: 'bottle', grams: 300, measure: '1 bottle (300ml)', kcal: 42, carbs: 10.6, fiber: 0.0, protein: 0.0, fat: 0.0, sugar: 10.6, gi: 63 },
  { extId: 'kfct-182', name: 'Packaged Mango Fruit Juice', localNames: ['mango juice'], category: 'Beverages', group: 'avoid', unit: 'glass', grams: 250, measure: '1 glass (250ml)', kcal: 51, carbs: 12.6, fiber: 0.2, protein: 0.2, fat: 0.0, sugar: 11.8, gi: 65 },
  { extId: 'kfct-183', name: 'Sugarcane Juice (Fresh Pressed)', localNames: ['miwa juice'], category: 'Beverages', group: 'avoid', unit: 'glass', grams: 250, measure: '1 glass (250ml)', kcal: 74, carbs: 18.5, fiber: 0.0, protein: 0.2, fat: 0.0, sugar: 17.5, gi: 65 },
  { extId: 'kfct-184', name: 'Dark Chocolate (85% Cacao)', localNames: ['dark chocolate'], category: 'Bakery & Snacks', group: 'approved', unit: 'squares', grams: 25, measure: '2-3 squares (25g)', kcal: 598, carbs: 26.0, fiber: 12.0, protein: 10.0, fat: 48.0, sugar: 13.5, gi: 20 },
  { extId: 'kfct-185', name: 'White Granulated Sugar', localNames: ['sukari', 'sugar'], category: 'Condiments & Sweeteners', group: 'avoid', unit: 'tsp', grams: 5, measure: '1 tsp (5g)', kcal: 387, carbs: 100.0, fiber: 0.0, protein: 0.0, fat: 0.0, sugar: 100.0, gi: 65 },
  { extId: 'kfct-186', name: 'Raw Honey (Asali)', localNames: ['asali', 'honey'], category: 'Condiments & Sweeteners', group: 'avoid', unit: 'tbsp', grams: 21, measure: '1 tbsp (21g)', kcal: 304, carbs: 82.4, fiber: 0.2, protein: 0.3, fat: 0.0, sugar: 82.1, gi: 58 },
  { extId: 'kfct-187', name: 'Apple Cider Vinegar', localNames: ['vinegar'], category: 'Condiments & Sweeteners', group: 'approved', unit: 'tbsp', grams: 15, measure: '1 tbsp (15ml)', kcal: 22, carbs: 0.9, fiber: 0.0, protein: 0.0, fat: 0.0, sugar: 0.4, gi: 0 },
  { extId: 'kfct-188', name: 'Tomato Chili Sauce (Pilipili)', localNames: ['pilipili', 'chili sauce'], category: 'Condiments & Sweeteners', group: 'approved', unit: 'tbsp', grams: 15, measure: '1 tbsp (15g)', kcal: 32, carbs: 6.5, fiber: 1.5, protein: 1.2, fat: 0.4, sugar: 3.5, gi: 15 },
  { extId: 'kfct-189', name: 'Mayonnaise (Full Fat)', localNames: ['mayo'], category: 'Fats & Oils', group: 'approved', unit: 'tbsp', grams: 15, measure: '1 tbsp (15g)', kcal: 680, carbs: 0.6, fiber: 0.0, protein: 1.0, fat: 74.9, sugar: 0.6, gi: 0 },
  { extId: 'kfct-190', name: 'Mustard (Yellow/Dijon)', localNames: ['mustard'], category: 'Condiments & Sweeteners', group: 'approved', unit: 'tsp', grams: 10, measure: '2 tsp (10g)', kcal: 66, carbs: 5.8, fiber: 4.0, protein: 4.4, fat: 3.3, sugar: 1.0, gi: 5 },

  // === EXTRA COMMON & TRADITIONAL ITEMS TO EXCEED 200 FOODS ===
  { extId: 'kfct-191', name: 'Mukimo with Beef Stew (Combined Plate)', localNames: ['mukimo beef'], category: 'Mixed Dishes', group: 'moderate_limit', unit: 'plate', grams: 300, measure: '1 moderate plate (300g)', kcal: 148, carbs: 16.5, fiber: 2.4, protein: 9.8, fat: 4.6, sugar: 1.4, gi: 58 },
  { extId: 'kfct-192', name: 'Mbuzi Wet Fry (Kenyan Goat Stir-Fry)', localNames: ['mbuzi wet fry'], category: 'Meat & Poultry', group: 'approved', unit: 'serving', grams: 180, measure: '1 bowl (180g)', kcal: 176, carbs: 2.8, fiber: 0.6, protein: 22.0, fat: 8.5, sugar: 1.2, gi: 0 },
  { extId: 'kfct-193', name: 'Kuku Choma (Charcoal Grilled Chicken Quarter)', localNames: ['kuku choma'], category: 'Meat & Poultry', group: 'approved', unit: 'quarter', grams: 180, measure: '1 leg quarter (180g)', kcal: 218, carbs: 0.4, fiber: 0.0, protein: 26.0, fat: 12.2, sugar: 0.0, gi: 0 },
  { extId: 'kfct-194', name: 'Kunde & Mboga Mix (Sauteed Cowpea & Amaranth Greens)', localNames: ['mboga mix'], category: 'Leafy Vegetables', group: 'approved', unit: 'cup', grams: 150, measure: '1 cup (150g)', kcal: 54, carbs: 4.6, fiber: 2.8, protein: 3.2, fat: 2.9, sugar: 0.4, gi: 15 },
  { extId: 'kfct-195', name: 'Mchuzi wa Nyama na Mabenda (Beef & Okra Stew)', localNames: ['beef okra'], category: 'Mixed Dishes', group: 'approved', unit: 'cup', grams: 220, measure: '1 bowl (220g)', kcal: 138, carbs: 4.2, fiber: 1.6, protein: 14.5, fat: 6.8, sugar: 1.2, gi: 12 },
  { extId: 'kfct-196', name: 'Cabbage & Carrot Coleslaw (Olive Oil Dressing)', localNames: ['coleslaw'], category: 'Vegetables', group: 'approved', unit: 'cup', grams: 120, measure: '1 cup (120g)', kcal: 78, carbs: 6.2, fiber: 2.2, protein: 1.1, fat: 5.5, sugar: 3.0, gi: 15 },
  { extId: 'kfct-197', name: 'Egg & Avocado Salad Bowl', localNames: ['egg avocado bowl'], category: 'Mixed Dishes', group: 'approved', unit: 'bowl', grams: 200, measure: '1 bowl (200g)', kcal: 162, carbs: 4.2, fiber: 3.0, protein: 7.8, fat: 12.8, sugar: 1.0, gi: 5 },
  { extId: 'kfct-198', name: 'Almond Milk (Unsweetened)', localNames: ['almond milk'], category: 'Beverages', group: 'approved', unit: 'cup', grams: 240, measure: '1 glass (240ml)', kcal: 15, carbs: 0.6, fiber: 0.3, protein: 0.6, fat: 1.2, sugar: 0.0, gi: 25 },
  { extId: 'kfct-199', name: 'Whey Protein Isolate (Unsweetened Powder)', localNames: ['whey protein'], category: 'Supplements & Protein', group: 'approved', unit: 'scoop', grams: 30, measure: '1 scoop (30g)', kcal: 375, carbs: 2.5, fiber: 0.0, protein: 88.0, fat: 1.0, sugar: 1.0, gi: 0 },
  { extId: 'kfct-200', name: 'Collagen Peptides (Unflavored)', localNames: ['collagen'], category: 'Supplements & Protein', group: 'approved', unit: 'scoop', grams: 15, measure: '1 tbsp/scoop (15g)', kcal: 360, carbs: 0.0, fiber: 0.0, protein: 90.0, fat: 0.0, sugar: 0.0, gi: 0 },
  { extId: 'kfct-201', name: 'Psyllium Husk (Isabgol Fiber)', localNames: ['psyllium husk'], category: 'Supplements & Protein', group: 'approved', unit: 'tbsp', grams: 10, measure: '1 tbsp (10g)', kcal: 190, carbs: 85.0, fiber: 80.0, protein: 2.0, fat: 0.5, sugar: 0.0, gi: 0 },
  { extId: 'kfct-202', name: 'Moringa Leaf Powder', localNames: ['mlonge', 'moringa'], category: 'Herbs & Spices', group: 'approved', unit: 'tsp', grams: 5, measure: '1 tsp (5g)', kcal: 205, carbs: 38.2, fiber: 19.2, protein: 27.1, fat: 2.3, sugar: 2.0, gi: 15 },
  { extId: 'kfct-203', name: 'Turmeric Powder (Manjano)', localNames: ['manjano', 'turmeric'], category: 'Herbs & Spices', group: 'approved', unit: 'tsp', grams: 5, measure: '1 tsp (5g)', kcal: 312, carbs: 67.1, fiber: 22.7, protein: 9.7, fat: 3.3, sugar: 3.2, gi: 5 },
  { extId: 'kfct-204', name: 'Cinnamon (Mdalasini, Ground)', localNames: ['mdalasini', 'cinnamon'], category: 'Herbs & Spices', group: 'approved', unit: 'tsp', grams: 5, measure: '1 tsp (5g)', kcal: 247, carbs: 80.6, fiber: 53.1, protein: 4.0, fat: 1.2, sugar: 2.2, gi: 5 },
  { extId: 'kfct-205', name: 'Kenyan Avocado & Tomato Salad with Olive Oil', localNames: ['kachumbari avocado'], category: 'Mixed Dishes', group: 'approved', unit: 'cup', grams: 160, measure: '1 cup (160g)', kcal: 112, carbs: 6.2, fiber: 3.9, protein: 1.4, fat: 9.6, sugar: 1.8, gi: 10 },
  { extId: 'kfct-206', name: 'Roasted Beef Cubes with Sukuma Wiki', localNames: ['beef sukuma'], category: 'Mixed Dishes', group: 'approved', unit: 'plate', grams: 280, measure: '1 plate (280g)', kcal: 152, carbs: 2.6, fiber: 1.8, protein: 15.8, fat: 8.6, sugar: 0.4, gi: 5 },
  { extId: 'kfct-207', name: 'Matoke & Beef Stew (Ndizi na Nyama)', localNames: ['ndizi nyama', 'matoke beef'], category: 'Mixed Dishes', group: 'moderate_limit', unit: 'bowl', grams: 260, measure: '1 bowl (260g)', kcal: 145, carbs: 14.5, fiber: 1.6, protein: 10.2, fat: 5.2, sugar: 1.0, gi: 52 },
  { extId: 'kfct-208', name: 'Tuzoo Plain Mursik (500ml Pack)', localNames: ['tuzo mursik'], category: 'Dairy & Fermented', group: 'approved', unit: 'cup', grams: 250, measure: '1 cup (250ml)', kcal: 65, carbs: 4.4, fiber: 0.0, protein: 3.5, fat: 3.6, sugar: 4.1, gi: 28, barcode: '6161100220019', source: 'open_food_facts' },
  { extId: 'kfct-209', name: 'Brookside Natural Plain Yogurt (Unsweetened)', localNames: ['brookside plain yogurt'], category: 'Dairy & Fermented', group: 'approved', unit: 'cup', grams: 150, measure: '1 cup (150g)', kcal: 64, carbs: 4.8, fiber: 0.0, protein: 3.8, fat: 3.4, sugar: 4.6, gi: 25, barcode: '6161100330018', source: 'open_food_facts' },
  { extId: 'kfct-210', name: 'Roasted Whole Tilapia with Kachumbari', localNames: ['choma tilapia'], category: 'Mixed Dishes', group: 'approved', unit: 'plate', grams: 260, measure: '1 fillet + kachumbari (260g)', kcal: 96, carbs: 2.0, fiber: 0.6, protein: 17.5, fat: 1.9, sugar: 1.0, gi: 5 },
];

export async function seedDatabase(
  db: DatabaseService,
  cryptoAuth: CryptoAuthService,
): Promise<{
  tenantId: string;
  foodsCount: number;
  usersSeeded: number;
  templatesCount: number;
}> {
  return db.withSystemContext(async (exec) => {
    // 1. Default tenant: afya-watch-institute
    const tenantRes = await exec.query<{ id: string }>(
      `INSERT INTO tenant.tenants (slug, name, default_glucose_unit)
       VALUES ('afya-watch-institute', 'Afya Watch Institute', 'mmol_l')
       ON CONFLICT (slug) DO UPDATE SET default_glucose_unit = 'mmol_l'
       RETURNING id`,
    );
    const tenantId = tenantRes.rows[0]!.id;

    // 2. 3 meal tracks (liberal, moderate, strict)
    const tracks = [
      {
        code: 'liberal',
        name: 'Liberal Low-Carb',
        description: 'Gentle carbohydrate reduction (50-100g net carbs/day) suited for sustainable transition and active lifestyles.',
        carbMax: 100,
        protein: 90,
        fasting: '14:10',
      },
      {
        code: 'moderate',
        name: 'Moderate Low-Carb',
        description: 'Balanced insulin-sensitizing protocol (25-50g net carbs/day) paired with 16:8 intermittent fasting.',
        carbMax: 50,
        protein: 100,
        fasting: '16:8',
      },
      {
        code: 'strict',
        name: 'Strict Metabolic Reset',
        description: 'Therapeutic ketogenic carbohydrate restriction (<=25g net carbs/day) for intensive glycemic & insulin remission.',
        carbMax: 25,
        protein: 110,
        fasting: '16:8',
      },
    ];
    for (const t of tracks) {
      await exec.query(
        `INSERT INTO clinical.meal_tracks
          (tenant_id, code, name, description, default_daily_carb_max_g, default_daily_protein_g, default_fasting_protocol)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (tenant_id, code) DO NOTHING`,
        [tenantId, t.code, t.name, t.description, t.carbMax, t.protein, t.fasting],
      );
    }

    // 3. 7-marker scorecard thresholds
    const thresholds = [
      { marker: 'waist_circumference', sex: 'female', unit: 'cm', low: { lt: 80 }, mod: { min: 80, lt: 88 }, high: { gte: 88 } },
      { marker: 'waist_circumference', sex: 'male', unit: 'cm', low: { lt: 94 }, mod: { min: 94, lt: 102 }, high: { gte: 102 } },
      { marker: 'blood_pressure', sex: 'all', unit: 'mmHg', low: { sbp_lt: 120, dbp_lt: 80 }, mod: { sbp_min: 120, dbp_min: 80 }, high: { sbp_gte: 140, dbp_gte: 90 } },
      { marker: 'fasting_blood_sugar', sex: 'all', unit: 'mmol/L', low: { lt: 5.6 }, mod: { min: 5.6, lt: 7.0 }, high: { gte: 7.0 } },
      { marker: 'hba1c', sex: 'all', unit: '%', low: { lt: 5.7 }, mod: { min: 5.7, lt: 6.5 }, high: { gte: 6.5 } },
      { marker: 'fasting_insulin', sex: 'all', unit: 'uIU/mL', low: { lt: 8.0 }, mod: { min: 8.0, lt: 15.0 }, high: { gte: 15.0 } },
      { marker: 'triglycerides', sex: 'all', unit: 'mmol/L', low: { lt: 1.7 }, mod: { min: 1.7, lt: 2.3 }, high: { gte: 2.3 } },
      { marker: 'hdl', sex: 'female', unit: 'mmol/L', low: { gte: 1.55 }, mod: { min: 1.29, lt: 1.55 }, high: { lt: 1.29 } },
      { marker: 'hdl', sex: 'male', unit: 'mmol/L', low: { gte: 1.3 }, mod: { min: 1.03, lt: 1.3 }, high: { lt: 1.03 } },
    ];
    for (const th of thresholds) {
      await exec.query(
        `INSERT INTO clinical.scorecard_thresholds
          (tenant_id, marker_code, biological_sex, unit, low_risk_rule, moderate_risk_rule, highest_risk_rule, version)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7::jsonb, 1)
         ON CONFLICT (tenant_id, marker_code, biological_sex, version) DO NOTHING`,
        [
          tenantId,
          th.marker,
          th.sex,
          th.unit,
          JSON.stringify(th.low),
          JSON.stringify(th.mod),
          JSON.stringify(th.high),
        ],
      );
    }

    // 4. 12 weekly educational themes
    const themes = [
      { week: 1, stage: 'Discovery', title: 'Understanding Insulin Resistance', summary: 'Why fasting insulin rises years before blood sugar and how lowering glucose spikes restores metabolic flexibility.', prompt: 'Which daily habit gives you the most stable energy right now?', affirmation: 'I am learning to listen to my body with curiosity and patience.' },
      { week: 2, stage: 'Discovery', title: 'Reading Your 7-Marker Scorecard', summary: 'Connecting waist-to-height ratio, triglycerides, HDL, HbA1c, and HOMA-IR into one clear picture.', prompt: 'Which of your 7 markers are you most excited to improve over the next 90 days?', affirmation: 'Numbers are neutral guideposts helping me move toward vitality.' },
      { week: 3, stage: 'Commitment', title: 'Building the Kenyan Low-Carb Plate', summary: 'Half plate non-starchy greens (sukuma wiki, terere, managu), palm-sized protein, and generous healthy fats like parachichi.', prompt: 'What Kenyan traditional vegetable can you add to lunch and dinner this week?', affirmation: 'Nourishing whole foods from my own kitchen support my healing.' },
      { week: 4, stage: 'Commitment', title: 'Sleep, Hydration & Electrolytes', summary: 'Why 7-8 hours of quality sleep and adequate water + mineral salt prevent cravings and morning glucose surges.', prompt: 'What is one screen-free wind-down habit you can practice 30 minutes before bed?', affirmation: 'Rest is active metabolic repair, not laziness.' },
      { week: 5, stage: 'Level Up', title: 'Gentle Intermittent Fasting Windows', summary: 'Transitioning smoothly from 12:12 to 14:10 or 16:8 without skipping hydration or forcing hunger.', prompt: 'When does your body naturally feel ready for its first meal of the day?', affirmation: 'I honor both nourishment and restorative fasting windows.' },
      { week: 6, stage: 'Level Up', title: 'Post-Meal Movement & Muscle Sensitivity', summary: 'How a 15-minute walk after eating acts as a natural glucose sponge for skeletal muscles.', prompt: 'Where can you fit a 10-15 minute walk after your largest meal?', affirmation: 'Every step after meals strengthens my insulin sensitivity.' },
      { week: 7, stage: 'Level Up', title: 'Navigating Family Meals & Celebrations', summary: 'Sharing Kenyan family dishes—enjoying nyama choma, kachumbari, and greens while staying aligned with your goals.', prompt: 'How can you invite a family member or friend to share a healthy meal with you?', affirmation: 'My wellness fits joyfully inside my family and community.' },
      { week: 8, stage: 'Optimise', title: 'Stress, Cortisol & Blood Glucose', summary: 'Managing work and life stress with breathing, prayer/mindfulness, and boundaries to calm cortisol-driven glucose rise.', prompt: 'What 5-minute reset calms your nervous system on busy days?', affirmation: 'Peace in my mind brings steadiness to my metabolism.' },
      { week: 9, stage: 'Optimise', title: 'Gut Health & Fermented Kenyan Foods', summary: 'Leveraging mursik, mala, fermented millet uji, and fiber-rich greens to support microbiome diversity.', prompt: 'Which fermented or high-fiber whole food settled best with your digestion?', affirmation: 'I feed my gut ecosystem with living, traditional nourishment.' },
      { week: 10, stage: 'Optimise', title: 'Protein Adequacy & Strength', summary: 'Protecting lean muscle mass while shedding visceral fat with eggs, omena, tilapia, legumes, and resistance movement.', prompt: 'Are you hitting your protein target at your first meal of the day?', affirmation: 'I am building resilient strength that carries me forward.' },
      { week: 11, stage: 'Freedom', title: 'Reviewing Your 90-Day Arc', summary: 'Comparing baseline logs and energy with today, and preparing for Day-90 labs and your Future Self letter.', prompt: 'What non-scale victory are you proudest of since Day 1?', affirmation: 'Consistency over perfection has transformed my daily life.' },
      { week: 12, stage: 'Freedom', title: 'Sustaining Metabolic Freedom', summary: 'Designing a flexible long-term rhythm with your family kitchen, weekly meal schedule, and periodic check-ins.', prompt: 'Which two keystone habits will you keep effortlessly for the next year?', affirmation: 'Metabolic wellness is now my natural way of living.' },
    ];
    for (const th of themes) {
      await exec.query(
        `INSERT INTO journal.weekly_themes
          (week_number, stage_name, title, summary, reflection_prompt, daily_affirmation)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (week_number) DO NOTHING`,
        [th.week, th.stage, th.title, th.summary, th.prompt, th.affirmation],
      );
    }

    // 5. 210 Kenyan & common foods (nutrition.foods)
    const foodIdByExtId = new Map<string, string>();
    for (const f of SEED_FOODS) {
      const foodId = deterministicUuid('food', f.extId);
      foodIdByExtId.set(f.extId, foodId);
      await exec.query(
        `INSERT INTO nutrition.foods (
          id, tenant_id, source, external_id, barcode, name, local_names, category, afyattude_group,
          serving_unit, serving_grams, household_measure,
          kcal_per_100g, carbs_g_per_100g, fiber_g_per_100g, protein_g_per_100g, fat_g_per_100g,
          sugar_g_per_100g, glycemic_index, is_verified
        ) VALUES (
          $1, NULL, $2, $3, $4, $5, $6, $7, $8,
          $9, $10, $11,
          $12, $13, $14, $15, $16,
          $17, $18, true
        )
        ON CONFLICT (id) DO NOTHING`,
        [
          foodId,
          f.source ?? 'kfct_2018',
          f.extId,
          f.barcode ?? null,
          f.name,
          f.localNames ?? [],
          f.category,
          f.group,
          f.unit,
          f.grams,
          f.measure,
          f.kcal,
          f.carbs,
          f.fiber,
          f.protein,
          f.fat,
          f.sugar ?? 0,
          f.gi ?? null,
        ],
      );
    }

    // 6. Default tenant.ai_provider_configs rows
    const aiConfigs = [
      { scope: 'global', useGlobal: false },
      { scope: 'client_triage', useGlobal: true },
      { scope: 'admin_copilot', useGlobal: true },
      { scope: 'reports', useGlobal: true },
    ];
    for (const cfg of aiConfigs) {
      await exec.query(
        `INSERT INTO tenant.ai_provider_configs
          (tenant_id, provider_id, workload_scope, model_name, use_global_default, zero_retention_verified, is_enabled)
         VALUES ($1, 'openai', $2, 'gpt-4o-mini', $3, true, true)
         ON CONFLICT (tenant_id, workload_scope) DO NOTHING`,
        [tenantId, cfg.scope, cfg.useGlobal],
      );
    }

    // 7. Demo Users (Password123!)
    const passwordHash = await cryptoAuth.hashPassword('Password123!');
    const demoUsers = [
      {
        key: 'admin',
        email: 'admin@afyattude.org',
        fullName: 'Afyattude Admin',
        role: 'admin',
        phone: '+254700000001',
      },
      {
        key: 'clinician',
        email: 'dr.joseph@afyattude.org',
        fullName: 'Dr. Joseph Kariuki',
        role: 'clinician',
        phone: '+254700000002',
      },
      {
        key: 'coach',
        email: 'coach@afyattude.org',
        fullName: 'Coach Amina Ochieng',
        role: 'coach',
        phone: '+254700000003',
      },
      {
        key: 'mwangi',
        email: 'mwangi@afyattude.org',
        fullName: 'Mwangi Kamau',
        role: 'member',
        phone: '+254711000101',
      },
      {
        key: 'grace',
        email: 'grace@afyattude.org',
        fullName: 'Grace Wanjiku',
        role: 'member',
        phone: '+254711000102',
      },
      {
        key: 'pending',
        email: 'pending@afyattude.org',
        fullName: 'Pending Member',
        role: 'member',
        phone: '+254711000103',
      },
    ] as const;

    const userIds = new Map<string, string>();
    for (const u of demoUsers) {
      const uid = deterministicUuid('user', `${tenantId}:${u.email}`);
      await exec.query(
        `INSERT INTO identity.users
          (id, tenant_id, email, phone, full_name, password_hash, role, account_status, preferred_glucose_unit)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'active', 'mmol_l')
         ON CONFLICT (tenant_id, email) DO NOTHING`,
        [uid, tenantId, u.email, u.phone, u.fullName, passwordHash, u.role],
      );
      const found = await exec.query<{ id: string }>(
        'SELECT id FROM identity.users WHERE tenant_id = $1 AND email = $2',
        [tenantId, u.email],
      );
      userIds.set(u.key, found.rows[0]!.id);
    }

    const clinicianId = userIds.get('clinician')!;
    const adminId = userIds.get('admin')!;
    const mwangiId = userIds.get('mwangi')!;
    const graceId = userIds.get('grace')!;
    const pendingId = userIds.get('pending')!;

    const todayStr = new Date().toISOString().slice(0, 10);
    const day90Str = new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10);

    // Member profiles
    await exec.query(
      `INSERT INTO clinical.member_profiles (
        user_id, tenant_id, assigned_clinician_id, enrollment_status,
        program_start_date, day_90_unlock_date, age, biological_sex,
        height_cm, baseline_weight_kg, baseline_waist_cm, selected_track_code,
        fertility_module_enabled, weekly_smart_goals, approved_by, approved_at
      ) VALUES (
        $1, $2, $3, 'approved_active',
        $4::date, $5::date, 38, 'male',
        175, 88, 99, 'moderate',
        false, '["Walk 20 min after dinner", "Hit <50g net carbs"]'::jsonb, $3, now()
      )
      ON CONFLICT (user_id) DO NOTHING`,
      [mwangiId, tenantId, clinicianId, todayStr, day90Str],
    );

    await exec.query(
      `INSERT INTO clinical.member_profiles (
        user_id, tenant_id, assigned_clinician_id, enrollment_status,
        program_start_date, day_90_unlock_date, age, biological_sex,
        height_cm, baseline_weight_kg, baseline_waist_cm, selected_track_code,
        fertility_module_enabled, weekly_smart_goals, approved_by, approved_at
      ) VALUES (
        $1, $2, $3, 'approved_active',
        $4::date, $5::date, 35, 'female',
        164, 74, 86, 'moderate',
        true, '["Cook sukuma wiki with dinner", "16:8 fasting 5 days/week"]'::jsonb, $3, now()
      )
      ON CONFLICT (user_id) DO NOTHING`,
      [graceId, tenantId, clinicianId, todayStr, day90Str],
    );

    await exec.query(
      `INSERT INTO clinical.member_profiles (
        user_id, tenant_id, enrollment_status, age, biological_sex,
        height_cm, baseline_weight_kg, baseline_waist_cm, selected_track_code,
        weekly_smart_goals
      ) VALUES (
        $1, $2, 'pending_clinician_approval', 42, 'female',
        166, 82, 93, 'moderate', '["Log fasting glucose daily"]'::jsonb
      )
      ON CONFLICT (user_id) DO NOTHING`,
      [pendingId, tenantId],
    );

    // Active Family Household for Mwangi & Grace
    const householdId = deterministicUuid('household', `${tenantId}:kamau-family`);
    await exec.query(
      `INSERT INTO nutrition.households (id, tenant_id, name, invite_code, created_by)
       VALUES ($1, $2, 'Kamau Family Kitchen', 'KAMAU2026', $3)
       ON CONFLICT (invite_code) DO NOTHING`,
      [householdId, tenantId, mwangiId],
    );
    const hhRes = await exec.query<{ id: string }>(
      "SELECT id FROM nutrition.households WHERE invite_code = 'KAMAU2026'",
    );
    const resolvedHouseholdId = hhRes.rows[0]!.id;
    await exec.query(
      `INSERT INTO nutrition.household_members (household_id, user_id, role, share_saved_meals, share_weekly_schedule)
       VALUES ($1, $2, 'creator', true, true), ($1, $3, 'member', true, true)
       ON CONFLICT (household_id, user_id) DO NOTHING`,
      [resolvedHouseholdId, mwangiId, graceId],
    );

    // 8. Admin Saved Meals & 3 Admin Meal Plan Templates (liberal, moderate, strict, Mon-Sun)
    const specByExt = new Map(SEED_FOODS.map((f) => [f.extId, f]));
    const createTemplateMeal = async (
      key: string,
      name: string,
      description: string,
      items: Array<{ extId: string; grams: number; qty: string }>,
    ): Promise<string> => {
      const mealId = deterministicUuid('admin-meal', `${tenantId}:${key}`);
      const macrosList = items.map((it) => {
        const f = specByExt.get(it.extId)!;
        return computeFoodPortionMacros(
          {
            kcalPer100g: f.kcal,
            carbsGPer100g: f.carbs,
            fiberGPer100g: f.fiber,
            proteinGPer100g: f.protein,
            fatGPer100g: f.fat,
          },
          it.grams,
          1,
        );
      });
      const totals = sumMealMacros(macrosList);

      await exec.query(
        `INSERT INTO nutrition.saved_meals (
          id, tenant_id, owner_user_id, household_id, scope, name, description, is_favorite,
          serving_kcal, serving_carbs_g, serving_fiber_g, serving_net_carbs_g, serving_protein_g, serving_fat_g
        ) VALUES ($1, $2, $3, NULL, 'admin_template', $4, $5, true, $6, $7, $8, $9, $10, $11)
        ON CONFLICT (id) DO NOTHING`,
        [
          mealId,
          tenantId,
          adminId,
          name,
          description,
          totals.kcal,
          totals.carbsG,
          totals.fiberG,
          totals.netCarbsG,
          totals.proteinG,
          totals.fatG,
        ],
      );

      const existingItems = await exec.query<{ c: string | number }>(
        'SELECT COUNT(*) AS c FROM nutrition.saved_meal_items WHERE saved_meal_id = $1',
        [mealId],
      );
      if (Number(existingItems.rows[0]?.c ?? 0) === 0) {
        for (const it of items) {
          await exec.query(
            `INSERT INTO nutrition.saved_meal_items (saved_meal_id, food_id, grams, household_qty_label)
             VALUES ($1, $2, $3, $4)`,
            [mealId, foodIdByExtId.get(it.extId)!, it.grams, it.qty],
          );
        }
      }
      return mealId;
    };

    const meals = {
      eggsAvocado: await createTemplateMeal('eggs-avocado', 'Boiled Eggs, Avocado & Unsweetened Chai', 'Classic low-carb Kenyan breakfast', [
        { extId: 'kfct-117', grams: 100, qty: '2 large eggs' },
        { extId: 'kfct-135', grams: 80, qty: '0.5 medium avocado' },
        { extId: 'kfct-173', grams: 240, qty: '1 mug chai' },
      ]),
      omeletteGreens: await createTemplateMeal('omelette-greens', 'Kenyan Spanish Omelette & Sukuma Wiki', 'Savory high-protein breakfast', [
        { extId: 'kfct-119', grams: 160, qty: '2-egg omelette' },
        { extId: 'kfct-002', grams: 120, qty: '1 cup sukuma wiki' },
      ]),
      milletUjiEggs: await createTemplateMeal('millet-uji-eggs', 'Fermented Millet Uji & Boiled Eggs', 'Liberal track breakfast with fermented grain', [
        { extId: 'kfct-043', grams: 240, qty: '1 mug wimbi uji' },
        { extId: 'kfct-117', grams: 100, qty: '2 large eggs' },
      ]),
      tilapiaSukuma: await createTemplateMeal('tilapia-sukuma', 'Grilled Tilapia, Sukuma Wiki & Kachumbari', 'Insulin-friendly Kenyan lunch', [
        { extId: 'kfct-096', grams: 180, qty: '1 tilapia fillet' },
        { extId: 'kfct-002', grams: 150, qty: '1.5 cups sukuma wiki' },
        { extId: 'kfct-013', grams: 100, qty: '0.5 cup kachumbari' },
      ]),
      ndenguNduma: await createTemplateMeal('ndengu-nduma', 'Coconut Ndengu, Boiled Nduma & Cabbage', 'Plant-forward liberal lunch', [
        { extId: 'kfct-082', grams: 180, qty: '1 cup ndengu' },
        { extId: 'kfct-046', grams: 120, qty: '2 slices nduma' },
        { extId: 'kfct-010', grams: 120, qty: '1 cup cabbage' },
      ]),
      omenaManagu: await createTemplateMeal('omena-managu', 'Omena Stew, Managu & Brown Ugali (Small)', 'Traditional Lake Victoria nutrient-dense plate', [
        { extId: 'kfct-095', grams: 130, qty: '0.75 cup omena stew' },
        { extId: 'kfct-004', grams: 150, qty: '1 cup managu' },
        { extId: 'kfct-042', grams: 100, qty: '1 small brown ugali' },
      ]),
      nyamaChomaGreens: await createTemplateMeal('nyama-choma-greens', 'Mbuzi Choma, Terere & Avocado', 'Strict low-carb Kenyan dinner', [
        { extId: 'kfct-106', grams: 150, qty: '150g mbuzi choma' },
        { extId: 'kfct-003', grams: 150, qty: '1 cup terere' },
        { extId: 'kfct-135', grams: 80, qty: '0.5 avocado' },
      ]),
      kukuKienyejiCauli: await createTemplateMeal('kuku-cauli', 'Kuku Kienyeji Stew & Cauliflower Rice', 'Comforting dinner without glucose spike', [
        { extId: 'kfct-112', grams: 180, qty: '1 bowl kuku kienyeji' },
        { extId: 'kfct-070', grams: 150, qty: '1 cup cauliflower rice' },
      ]),
      mursikMacadamia: await createTemplateMeal('mursik-macadamia', 'Mursik & Kenyan Macadamia Nuts', 'Probiotic + healthy fat snack', [
        { extId: 'kfct-123', grams: 200, qty: '1 small glass mursik' },
        { extId: 'kfct-143', grams: 30, qty: '10 macadamia nuts' },
      ]),
    };

    const templateTracks: Array<{
      code: 'liberal' | 'moderate' | 'strict';
      name: string;
      breakfastOdd: string;
      breakfastEven: string;
      lunchOdd: string;
      lunchEven: string;
      dinnerOdd: string;
      dinnerEven: string;
      snack: string;
    }> = [
      {
        code: 'liberal',
        name: 'Afyattude Liberal Kenyan 7-Day Template',
        breakfastOdd: meals.milletUjiEggs,
        breakfastEven: meals.eggsAvocado,
        lunchOdd: meals.ndenguNduma,
        lunchEven: meals.omenaManagu,
        dinnerOdd: meals.tilapiaSukuma,
        dinnerEven: meals.kukuKienyejiCauli,
        snack: meals.mursikMacadamia,
      },
      {
        code: 'moderate',
        name: 'Afyattude Moderate Kenyan 7-Day Template',
        breakfastOdd: meals.eggsAvocado,
        breakfastEven: meals.omeletteGreens,
        lunchOdd: meals.tilapiaSukuma,
        lunchEven: meals.omenaManagu,
        dinnerOdd: meals.nyamaChomaGreens,
        dinnerEven: meals.kukuKienyejiCauli,
        snack: meals.mursikMacadamia,
      },
      {
        code: 'strict',
        name: 'Afyattude Strict Reset Kenyan 7-Day Template',
        breakfastOdd: meals.omeletteGreens,
        breakfastEven: meals.eggsAvocado,
        lunchOdd: meals.tilapiaSukuma,
        lunchEven: meals.nyamaChomaGreens,
        dinnerOdd: meals.kukuKienyejiCauli,
        dinnerEven: meals.nyamaChomaGreens,
        snack: meals.mursikMacadamia,
      },
    ];

    for (const tmpl of templateTracks) {
      const schedId = deterministicUuid('admin-template', `${tenantId}:${tmpl.code}`);
      await exec.query(
        `INSERT INTO meal_plan.weekly_schedules
          (id, tenant_id, owner_user_id, household_id, track_code, is_admin_template, name, is_active, auto_rollover)
         VALUES ($1, $2, NULL, NULL, $3, true, $4, true, true)
         ON CONFLICT (id) DO NOTHING`,
        [schedId, tenantId, tmpl.code, tmpl.name],
      );

      for (let day = 1; day <= 7; day++) {
        const odd = day % 2 === 1;
        const slots: Array<{ slot: string; mealId: string }> = [
          { slot: 'breakfast', mealId: odd ? tmpl.breakfastOdd : tmpl.breakfastEven },
          { slot: 'lunch', mealId: odd ? tmpl.lunchOdd : tmpl.lunchEven },
          { slot: 'dinner', mealId: odd ? tmpl.dinnerOdd : tmpl.dinnerEven },
          { slot: 'snack_1', mealId: tmpl.snack },
        ];
        for (const s of slots) {
          await exec.query(
            `INSERT INTO meal_plan.schedule_slots
              (schedule_id, day_of_week, meal_slot, saved_meal_id, portion_multiplier)
             VALUES ($1, $2, $3, $4, 1.0)
             ON CONFLICT (schedule_id, day_of_week, meal_slot) DO NOTHING`,
            [schedId, day, s.slot, s.mealId],
          );
        }
      }
    }

    return {
      tenantId,
      foodsCount: SEED_FOODS.length,
      usersSeeded: demoUsers.length,
      templatesCount: templateTracks.length,
    };
  });
}

const isDirectEntry =
  Boolean(process.argv[1]) &&
  path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1]!);

if (isDirectEntry) {
  (async () => {
    const db = new DatabaseService({ autoMigrate: true });
    await db.init();
    const cryptoAuth = new CryptoAuthService();
    const summary = await seedDatabase(db, cryptoAuth);
    console.log(
      `Seed complete (${db.getMode()}): tenant=${summary.tenantId}, foods=${summary.foodsCount}, users=${summary.usersSeeded}, templates=${summary.templatesCount}`,
    );
    await db.close();
  })().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
