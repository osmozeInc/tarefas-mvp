import React from 'react';
import {
  Folder,
  Home,
  Briefcase,
  GraduationCap,
  BookOpen,
  Wallet,
  ShoppingCart,
  HeartPulse,
  Dumbbell,
  Plane,
  Heart,
  Car,
  PawPrint,
  Utensils,
  Lightbulb,
  Target,
  Rocket,
  Gamepad2,
  Music,
  User,
  Users,
  Baby,
  Wrench,
  Sprout,
  CalendarDays,
  Gift,
  PartyPopper,
  Code,
  // Legados: fora do seletor, mas ainda desenhados para espaços antigos
  Zap,
  Globe,
  Layers,
  Star,
  Bookmark,
  Terminal,
  Cpu,
  Compass,
  Award,
  Shield,
} from 'lucide-react';

export const SPACE_ICON_OPTIONS = [
  { id: 'folder', icon: Folder, label: 'Geral' },
  { id: 'house', icon: Home, label: 'Casa' },
  { id: 'briefcase', icon: Briefcase, label: 'Trabalho' },
  { id: 'graduation', icon: GraduationCap, label: 'Estudos' },
  { id: 'book', icon: BookOpen, label: 'Leitura' },
  { id: 'wallet', icon: Wallet, label: 'Finanças' },
  { id: 'cart', icon: ShoppingCart, label: 'Compras' },
  { id: 'health', icon: HeartPulse, label: 'Saúde' },
  { id: 'gym', icon: Dumbbell, label: 'Academia' },
  { id: 'plane', icon: Plane, label: 'Viagem' },
  { id: 'heart', icon: Heart, label: 'Casal' },
  { id: 'car', icon: Car, label: 'Veículo' },
  { id: 'pets', icon: PawPrint, label: 'Pets' },
  { id: 'kitchen', icon: Utensils, label: 'Cozinha' },
  { id: 'idea', icon: Lightbulb, label: 'Ideias' },
  { id: 'target', icon: Target, label: 'Metas' },
  { id: 'rocket', icon: Rocket, label: 'Projetos' },
  { id: 'games', icon: Gamepad2, label: 'Lazer' },
  { id: 'music', icon: Music, label: 'Música' },
  { id: 'user', icon: User, label: 'Pessoal' },
  { id: 'family', icon: Users, label: 'Família' },
  { id: 'baby', icon: Baby, label: 'Filhos' },
  { id: 'wrench', icon: Wrench, label: 'Manutenção' },
  { id: 'garden', icon: Sprout, label: 'Jardim' },
  { id: 'calendar', icon: CalendarDays, label: 'Eventos' },
  { id: 'gift', icon: Gift, label: 'Presentes' },
  { id: 'party', icon: PartyPopper, label: 'Festa' },
  { id: 'code', icon: Code, label: 'Tecnologia' },
];

// Ícones retirados do seletor. Espaços que já os usam continuam com o mesmo ícone.
const LEGACY_ICONS: Record<string, typeof Folder> = {
  zap: Zap,
  globe: Globe,
  layers: Layers,
  star: Star,
  bookmark: Bookmark,
  terminal: Terminal,
  cpu: Cpu,
  compass: Compass,
  award: Award,
  shield: Shield,
};

function resolveIcon(key?: string | null): typeof Folder | null {
  if (!key) return null;
  return SPACE_ICON_OPTIONS.find((o) => o.id === key)?.icon ?? LEGACY_ICONS[key] ?? null;
}

/** Chave válida para o formulário. Ícones legados são preservados: salvar não os troca por pasta. */
export function normalizeIconKey(raw?: string | null): string {
  return raw && resolveIcon(raw) ? raw : 'folder';
}

export const SpaceIcon: React.FC<{ icon?: string | null; className?: string }> = ({
  icon,
  className = 'h-4 w-4',
}) => {
  const IconComponent =
    SPACE_ICON_OPTIONS.find((o) => o.id === icon)?.icon ?? (icon ? LEGACY_ICONS[icon] : undefined) ?? Folder;
  return <IconComponent className={className} />;
};
