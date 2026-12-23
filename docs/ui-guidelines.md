# UI guidelines

These rules apply to `apps/web`, `apps/mobile` and `apps/website`. CI enforces the hard rules automatically.

## Hard rule: no partially transparent backgrounds

Buttons, badges, cards, alerts, tooltips, tables, navigation bars, sticky headers, modal overlays and every other surface use **solid, opaque colours**.

Forbidden:

- Tailwind opacity modifiers on backgrounds: `bg-red-500/10`, `bg-white/80`, `bg-slate-900/50`
- `bg-opacity-*`
- Whole-element opacity on surfaces or controls: `opacity-80`, `disabled:opacity-60`, or CSS `opacity: 0.8`
- `backdrop-blur-*`
- CSS color backgrounds with alpha below 1, including `rgba(...)`, modern `rgb(... / alpha)`, and alpha-channel hex colors, in CSS or React Native styles

Use the solid tokens from `packages/ui-tokens` instead:

| Need | Use |
| --- | --- |
| Destructive button | `bg-danger text-danger-foreground hover:bg-[#8E1E18]` |
| Error alert surface | `bg-danger-surface border-danger-border` with dark red text |
| Card | `bg-card border border-border` |
| Success / warning / info pills | `bg-success-surface`, `bg-warning-surface`, `bg-info-surface` with matching `*-border` |

`pnpm ui:opacity-audit` scans `.tsx`, `.ts` and `.css` files and fails the build on any violation.

## Shared components

The web app's kit lives in `apps/web/src/components/ui/index.tsx`: Button, Card, Badge, Alert, Field, TextInput, TextArea, Select, StatTile, Spinner, EmptyState, Tabs and DataTable. Use these components instead of restyling raw elements. `Button` takes an `actionId` prop, which renders as `data-action` for the parity audit.

## Quality bar

- **Spacing:** follow the 4/8 px scale in `afyattudeSpacing`. No arbitrary one-off spacing.
- **Radii:** use the token values (`sm` 6, `md` 10, `lg` 14, `xl` 20).
- **Focus:** every interactive element shows a visible focus ring.
- **Contrast:** text meets WCAG AA. Status colours always pair with an icon or label, never colour alone.
- **States:** every data view has loading, empty and error states.
- **Layout:** layouts are responsive down to 360 px. Mobile touch targets are at least 44 pt.
- **Tone:** calm and clinical-warm, with forest green primary, terracotta accent and sand surfaces. Avoid generic template looks: no gradients-for-decoration, no glassmorphism, no stock-hero clichés.
- **Design check:** after UI changes, run `npx @enmera/ai-design-check` on `apps/web`, `apps/mobile` and `apps/website`, and fix what it reports.
