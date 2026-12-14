# @pi-aggregator/design

Vendored from an upstream design package (commit 47b4130) so this repo builds standalone.
Dropped `System.tsx`, `Services.tsx` (react-start / site specific) and `ThemeSwitcher.tsx` (unused).
Keep it in sync by hand; change upstream first when the change is generic.

Local changes, not upstream (port them over if wanted there):

- `Header`: menu button and logo share one icon size, centered in a flex row; title `text-xl`/`lg:text-2xl`.
- `SideNav`: `match` for detail pages, bold active item, a left drawer with backdrop and Esc on
  mobile, and a `footer` slot.
