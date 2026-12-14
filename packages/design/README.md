# @pi-aggregator/design

Vendored from `@example/packages/design` (commit 47b4130) so this repo builds standalone.
Dropped `System.tsx`, `Services.tsx` (react-start / example.com specific) and `ThemeSwitcher.tsx` (unused).
Keep it in sync by hand; change example.com first when the change is generic.

Local changes, not in example.com (port them over if wanted there):

- `Header`: menu button and logo share one icon size, centered in a flex row; title `text-xl`/`lg:text-2xl`.
- `SideNav`: item icons (`NavItem.Icon`), `match` for detail pages, active and hover states, a left
  drawer with backdrop and Esc on mobile, and a `footer` slot.
