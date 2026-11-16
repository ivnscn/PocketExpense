import type { Component } from 'vue';
import {
  Apple,
  ArrowLeftRight,
  Baby,
  BadgeEuro,
  Banknote,
  Bike,
  BookOpen,
  Briefcase,
  Building2,
  Bus,
  Calculator,
  Camera,
  Car,
  CircleDollarSign,
  Coffee,
  Coins,
  Compass,
  CreditCard,
  Droplets,
  Dumbbell,
  Film,
  Flame,
  Folder,
  Fuel,
  Gamepad2,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Key,
  Landmark,
  Laptop,
  Layers,
  Lock,
  Luggage,
  MapPin,
  Music,
  PawPrint,
  Percent,
  PiggyBank,
  Pill,
  Pizza,
  Plane,
  Receipt,
  Scale,
  Scissors,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Smartphone,
  Sofa,
  Sparkles,
  Stethoscope,
  Tag,
  Target,
  TrainFront,
  TrendingDown,
  TrendingUp,
  Tv,
  Utensils,
  Wallet,
  Wifi,
  Wine,
  Wrench,
  Zap,
} from 'lucide-vue-next';

export interface CuratedIconOption {
  id: string;
  label: string;
  group: 'Finanza' | 'Casa & Spesa' | 'Trasporti' | 'Vita & Lavoro';
  component: Component;
}

export interface FintechColorSwatch {
  hex: string;
  label: string;
}

/**
 * Strictly non-violet / non-lavender Fintech Liquid UI color swatches.
 */
export const FINTECH_COLOR_PALETTE: ReadonlyArray<FintechColorSwatch> = [
  { hex: '#0066FF', label: 'Blu Cobalto' },
  { hex: '#0284C7', label: 'Azzurro Oceano' },
  { hex: '#0891B2', label: 'Ciano' },
  { hex: '#0D9488', label: 'Teal' },
  { hex: '#059669', label: 'Smeraldo' },
  { hex: '#16A34A', label: 'Verde' },
  { hex: '#65A30D', label: 'Verde Oliva' },
  { hex: '#CA8A04', label: 'Oro' },
  { hex: '#D97706', label: 'Ambra' },
  { hex: '#EA580C', label: 'Arancio' },
  { hex: '#E11D48', label: 'Cremisi' },
  { hex: '#BE123C', label: 'Rosso Rubino' },
  { hex: '#475569', label: 'Ardesia' },
  { hex: '#111827', label: 'Grafite' },
];

export const CURATED_ICON_OPTIONS: ReadonlyArray<CuratedIconOption> = [
  // Finanza
  { id: 'wallet', label: 'Portafoglio', group: 'Finanza', component: Wallet },
  { id: 'landmark', label: 'Banca', group: 'Finanza', component: Landmark },
  { id: 'credit-card', label: 'Carta', group: 'Finanza', component: CreditCard },
  { id: 'banknote', label: 'Contanti', group: 'Finanza', component: Banknote },
  { id: 'piggy-bank', label: 'Salvadanaio', group: 'Finanza', component: PiggyBank },
  { id: 'coins', label: 'Monete', group: 'Finanza', component: Coins },
  { id: 'receipt', label: 'Ricevuta', group: 'Finanza', component: Receipt },
  { id: 'percent', label: 'Tasse / %', group: 'Finanza', component: Percent },
  { id: 'trending-up', label: 'Investimenti', group: 'Finanza', component: TrendingUp },
  { id: 'trending-down', label: 'Riduzione', group: 'Finanza', component: TrendingDown },
  { id: 'shield-check', label: 'Necessità', group: 'Finanza', component: ShieldCheck },
  { id: 'lock', label: 'Spesa fissa', group: 'Finanza', component: Lock },
  { id: 'scale', label: 'Bilancio', group: 'Finanza', component: Scale },
  { id: 'calculator', label: 'Contabilità', group: 'Finanza', component: Calculator },
  { id: 'badge-euro', label: 'Euro', group: 'Finanza', component: BadgeEuro },
  { id: 'circle-dollar-sign', label: 'Valuta', group: 'Finanza', component: CircleDollarSign },
  { id: 'target', label: 'Obiettivo', group: 'Finanza', component: Target },
  { id: 'arrow-left-right', label: 'Giroconto', group: 'Finanza', component: ArrowLeftRight },

  // Casa & Spesa
  { id: 'shopping-cart', label: 'Spesa', group: 'Casa & Spesa', component: ShoppingCart },
  { id: 'shopping-bag', label: 'Shopping', group: 'Casa & Spesa', component: ShoppingBag },
  { id: 'utensils', label: 'Ristoranti', group: 'Casa & Spesa', component: Utensils },
  { id: 'coffee', label: 'Caffè & Bar', group: 'Casa & Spesa', component: Coffee },
  { id: 'wine', label: 'Aperitivo', group: 'Casa & Spesa', component: Wine },
  { id: 'pizza', label: 'Take away', group: 'Casa & Spesa', component: Pizza },
  { id: 'apple', label: 'Alimentari', group: 'Casa & Spesa', component: Apple },
  { id: 'home', label: 'Casa', group: 'Casa & Spesa', component: Home },
  { id: 'building', label: 'Affitto / Condominio', group: 'Casa & Spesa', component: Building2 },
  { id: 'zap', label: 'Luce', group: 'Casa & Spesa', component: Zap },
  { id: 'droplets', label: 'Acqua', group: 'Casa & Spesa', component: Droplets },
  { id: 'flame', label: 'Gas', group: 'Casa & Spesa', component: Flame },
  { id: 'wifi', label: 'Internet', group: 'Casa & Spesa', component: Wifi },
  { id: 'smartphone', label: 'Telefono', group: 'Casa & Spesa', component: Smartphone },
  { id: 'tv', label: 'Streaming', group: 'Casa & Spesa', component: Tv },
  { id: 'wrench', label: 'Manutenzione', group: 'Casa & Spesa', component: Wrench },
  { id: 'sofa', label: 'Arredo', group: 'Casa & Spesa', component: Sofa },
  { id: 'key', label: 'Mutuo / Chiavi', group: 'Casa & Spesa', component: Key },

  // Trasporti
  { id: 'car', label: 'Auto', group: 'Trasporti', component: Car },
  { id: 'fuel', label: 'Carburante', group: 'Trasporti', component: Fuel },
  { id: 'bus', label: 'Trasporti', group: 'Trasporti', component: Bus },
  { id: 'train-front', label: 'Treno', group: 'Trasporti', component: TrainFront },
  { id: 'plane', label: 'Voli', group: 'Trasporti', component: Plane },
  { id: 'bike', label: 'Bici', group: 'Trasporti', component: Bike },
  { id: 'map-pin', label: 'Parcheggi / Pedaggi', group: 'Trasporti', component: MapPin },
  { id: 'compass', label: 'Escursioni', group: 'Trasporti', component: Compass },
  { id: 'luggage', label: 'Viaggi', group: 'Trasporti', component: Luggage },

  // Vita & Lavoro
  { id: 'heart-pulse', label: 'Salute', group: 'Vita & Lavoro', component: HeartPulse },
  { id: 'stethoscope', label: 'Visite mediche', group: 'Vita & Lavoro', component: Stethoscope },
  { id: 'pill', label: 'Farmacia', group: 'Vita & Lavoro', component: Pill },
  { id: 'dumbbell', label: 'Sport', group: 'Vita & Lavoro', component: Dumbbell },
  { id: 'briefcase', label: 'Lavoro / P.IVA', group: 'Vita & Lavoro', component: Briefcase },
  { id: 'laptop', label: 'Tech & Software', group: 'Vita & Lavoro', component: Laptop },
  { id: 'graduation-cap', label: 'Formazione', group: 'Vita & Lavoro', component: GraduationCap },
  { id: 'book-open', label: 'Libri', group: 'Vita & Lavoro', component: BookOpen },
  { id: 'sparkles', label: 'Svago', group: 'Vita & Lavoro', component: Sparkles },
  { id: 'gift', label: 'Regali', group: 'Vita & Lavoro', component: Gift },
  { id: 'music', label: 'Musica', group: 'Vita & Lavoro', component: Music },
  { id: 'film', label: 'Cinema', group: 'Vita & Lavoro', component: Film },
  { id: 'gamepad-2', label: 'Gaming', group: 'Vita & Lavoro', component: Gamepad2 },
  { id: 'camera', label: 'Foto & Media', group: 'Vita & Lavoro', component: Camera },
  { id: 'paw-print', label: 'Animali', group: 'Vita & Lavoro', component: PawPrint },
  { id: 'baby', label: 'Famiglia', group: 'Vita & Lavoro', component: Baby },
  { id: 'shirt', label: 'Abbigliamento', group: 'Vita & Lavoro', component: Shirt },
  { id: 'scissors', label: 'Cura persona', group: 'Vita & Lavoro', component: Scissors },
  { id: 'sliders-horizontal', label: 'Variabile', group: 'Vita & Lavoro', component: SlidersHorizontal },
  { id: 'tag', label: 'Etichetta', group: 'Vita & Lavoro', component: Tag },
  { id: 'layers', label: 'Gruppo', group: 'Vita & Lavoro', component: Layers },
  { id: 'folder', label: 'Cartella', group: 'Vita & Lavoro', component: Folder },
];

export const CATEGORY_ICON_MAP: Record<string, Component> = Object.fromEntries(
  CURATED_ICON_OPTIONS.map((item) => [item.id, item.component]),
);

export function resolveCategoryIcon(iconName?: string): Component {
  if (!iconName) return Tag;
  return CATEGORY_ICON_MAP[iconName] ?? Tag;
}
