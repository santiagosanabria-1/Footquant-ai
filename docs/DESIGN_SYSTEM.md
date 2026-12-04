# Sistema de diseño — FootQuant AI

Fuente de verdad: `packages/ui/src/styles/globals.css` (tokens) y `packages/ui/src/components/` (componentes). Referencia viva en la web: `/sistema-diseno`.

## Principios

- Light premium, sobrio, orientado a datos. Sin gradientes gratuitos, glassmorphism, emojis decorativos ni tarjetas gigantes.
- Toda cifra muestra su tipo de dato (`DataKindBadge`): observado, estimación, simulación o sintético (ADR-0008).
- Estados explícitos siempre: carga (`Skeleton`), vacío, datos insuficientes y error (`StateMessage`).
- WCAG 2.1 AA: foco visible, `prefers-reduced-motion`, contraste verificado.

## Color

| Token | Valor | Uso |
|---|---|---|
| `--background` | #F5F7FA | Fondo de página |
| `--card` | #FFFFFF | Superficies |
| `--foreground` | #102A43 | Texto principal |
| `--primary` | #047857 | Marca, acción principal |
| `--info` | #2563EB | Secundario / informativo (texto: `--info-strong`) |
| `--muted-foreground` | **#5F6E82** | Texto atenuado |
| `--border` | #E2E8F0 | Bordes decorativos |
| `--input` | #7D8BA1 | Borde de controles (≥3:1) |
| `--warning` | #D97706 | Aviso (solo superficies/iconos); texto: `--warning-strong` #B45309 |
| `--destructive` | #DC2626 | Error |

**Ajustes de contraste respecto a la paleta del brief:** #64748B sobre #F5F7FA da 4,43:1 (< 4,5), por eso el texto atenuado usa #5F6E82. #D97706 no alcanza 4,5:1 como texto; se usa #B45309. Detalle en `ARCHITECTURE.md`.

## Tipografía

Geist (sans) y Geist Mono (cifras tabulares e identificadores), cargadas con `next/font`.

## Componentes base

- shadcn/ui (Radix): `button`, `badge`, `card`, `skeleton`, `separator`, `tooltip`, `input`, `label`, `dropdown-menu`, `sheet`, `sidebar` (colapsable a iconos; en móvil se abre como `sheet`).
- Hooks: `@footquant/ui/hooks/use-mobile`.
- Propios: `data-kind-badge`, `state-message`, `status-indicator`.

Importación: `@footquant/ui/components/<nombre>`; utilidades en `@footquant/ui/lib/*`.

## Movimiento

Mínimo y funcional. Con `prefers-reduced-motion: reduce` se anulan animaciones y transiciones.
