import type { Component } from 'vue';
import {
  ArrowLeftRight,
  Banknote,
  Briefcase,
  Building2,
  Car,
  Coffee,
  CreditCard,
  Gift,
  HeartPulse,
  Home,
  Landmark,
  Plane,
  PiggyBank,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Tag,
  Utensils,
  Wallet,
  Zap,
} from 'lucide-vue-next';

export const CATEGORY_ICON_MAP: Record<string, Component> = {
  'shopping-cart': ShoppingCart,
  'shopping-bag': ShoppingBag,
  utensils: Utensils,
  coffee: Coffee,
  car: Car,
  home: Home,
  'heart-pulse': HeartPulse,
  sparkles: Sparkles,
  wallet: Wallet,
  landmark: Landmark,
  'credit-card': CreditCard,
  banknote: Banknote,
  'piggy-bank': PiggyBank,
  briefcase: Briefcase,
  plane: Plane,
  gift: Gift,
  zap: Zap,
  tag: Tag,
  'arrow-left-right': ArrowLeftRight,
  building: Building2,
};

export function resolveCategoryIcon(iconName?: string): Component {
  if (!iconName) return Tag;
  return CATEGORY_ICON_MAP[iconName] ?? Tag;
}
