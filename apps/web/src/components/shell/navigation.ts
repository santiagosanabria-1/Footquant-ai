import {
  CalendarDays,
  FlaskConical,
  LayoutDashboard,
  type LucideIcon,
  Palette,
  Settings,
  Trophy,
  Users,
} from 'lucide-react';

export interface NavItem {
  readonly title: string;
  readonly icon: LucideIcon;
  /** Sin href: módulo aún no disponible (se muestra deshabilitado, nunca con datos falsos). */
  readonly href?: '/' | '/administracion' | '/sistema-diseno';
}

export const PRIMARY_NAV: readonly NavItem[] = [
  { title: 'Panel', icon: LayoutDashboard, href: '/' },
  { title: 'Partidos', icon: CalendarDays },
  { title: 'Competiciones', icon: Trophy },
  { title: 'Jugadores', icon: Users },
  { title: 'Model Lab', icon: FlaskConical },
];

export const SECONDARY_NAV: readonly NavItem[] = [
  { title: 'Administración', icon: Settings, href: '/administracion' },
  { title: 'Sistema de diseño', icon: Palette, href: '/sistema-diseno' },
];
