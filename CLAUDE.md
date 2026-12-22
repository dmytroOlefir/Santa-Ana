# Styling conventions

## Build

Two-step build (`npm run build`, or `npm run dev` to watch):

1. `sass/main.scss` -> `.build/main.css` (Sass partials)
2. `sass/tailwind/tailwind.css` -> `dist/styles.css` (Tailwind v4, imports step 1)

Design tokens (colors, type, breakpoints, motion) live in the `@theme` block of `sass/tailwind/tailwind.css`. Sass-only values (`$bp-md`, `$ease-brand`) and mixins (`md`, `reduced-motion`) live in `sass/global/`.

## Where styles go

- `sass/foundation/`: fonts, base element rules (inside `@layer base`), typography, forms.
- `sass/layouts/_blocks.scss`: shared components (buttons, `.accent-dash`, `.image-decor`). Use `@layer components` + `@apply` for component classes.
- `sass/layouts/_header.scss`, `_footer.scss`: site chrome, written as plain CSS on a parent class.
- `sass/util/`: small plain-CSS helpers.
- Each partial that needs variables or mixins starts with `@use "../global" as *;`.

## Rules

1. The page container is the `container` utility: `margin-inline: auto`, `padding-inline: 1rem`, `max-width: 79.5rem` at 1280px, `92rem` at 1536px.
2. Breakpoints are only `sm` 640px, `md` 768px, `lg` 1024px, `xl` 1280px, `2xl` 1536px. Tailwind defaults are cleared with `--breakpoint-*: initial`.
3. Button base class is `.button`. Do not use `.btn`.
4. Button variants are `.button--primary` (orange) and `.button--secondary` (navy). Do not use `.btn-secondary`.
5. No custom spacing tokens or classes. Use Tailwind's default scale (`py-16`, `my-8`, `gap-6`, etc.).
6. For repeated child elements, add a class to the parent and style the children in CSS (for example `.main-menu > li > a`), not with utility classes on each child. Modifiers use BEM (`.main-menu__call`).
7. Headings: `h1`-`h3` use Geist bold; body uses Onest. Visual size is decoupled from semantic level with `.h1`/`.h2`/`.h3` classes (e.g. `<h1 class="h2">`). A `<span>` inside a heading renders in the accent color.
8. One-off layout and spacing on page sections stay as Tailwind utilities in the HTML.
9. Every Sass rule goes inside `@layer base` (element/typography rules) or `@layer components` (classes) so Tailwind utilities can override it. No unlayered rules.
10. Load web fonts from `@font-face` (self-hosted) or a `<link>` in the HTML, never a CSS `@import`.
11. Text on orange uses `text-on-accent` (black). White on `--color-accent` fails WCAG AA contrast.
12. JS hooks use `data-*` attributes (`data-menu`, `data-hero-copy`), never style classes. State is expressed with ARIA/data attributes and styled via `aria-expanded:` / `data-open:` variants.
