# Sampurn Chaturmas – Visual Design System (M2)

Status: draft for review. Built from M1 (`docs/M1-product-requirements.md`).

Skills applied in this pass (all eleven requested): design:design-system, spacing-8pt-grid, elevation-shadows, unslop, expokit, icon-motion, design-eng-workflows, back-navigation, swiss-motion-film, hairline, react-bits. Each section says which skill it follows. Hairline and React Bits are web-only and Swiss Motion Film is for films, so they apply to the web companion and store/promotional material only, not to the app screens.

---

## 1. Principles (design:design-system)

1. **Consistency over creativity.** One set of tokens, one component per job. Nothing is styled ad hoc on a screen.
2. **The book is the hero.** Chrome is quiet; the Marathi text carries the emotion.
3. **Devotional calm.** Few elements per screen, generous space, no hype.
4. **Documented or it doesn't exist.** Every token and component below has a name, a use, and a state list.

---

## 2. Colour tokens (60-30-10; unslop, Swiss Motion Film)

The palette is taken from the book's cover: royal blue and antique gold on a warm ivory reading surface.

| Token | Hex | Role | Share |
|---|---|---|---|
| `paper.page` | `#F7F1E3` | Warm ivory page background, reading surface | 60% |
| `paper.card` | `#FFFBF2` | Raised card / sheet surface | 60% |
| `ink.primary` | `#14286B` | Primary text, headings, royal blue | 30% |
| `ink.secondary` | `#4A5680` | Secondary text | 30% |
| `ink.muted` | `#7A829C` | Captions, meta, icons off-state | 30% |
| `hairline` | ink.primary at 10% | Dividers, borders | 30% |
| `accent.gold` | `#B8860B` | The one accent: selected state, primary CTA, key progress | 10% |
| `accent.goldText` | `#8A6508` | Gold used for text on ivory (contrast ≥ 4.5:1) | 10% |
| `positive` | `#2E7D4F` | Success (bookmark saved, purchase restored) | rare |
| `negative` | `#B3261E` | Destructive actions only | rare |

Rules:
- Gold appears once or twice per screen (unslop: one accent). Never gold text on blue or blue text on gold below 4.5:1.
- No gradients, no glows, no purple-blue surfaces (unslop: gradient and glow are slop signs).
- Royal blue is structure, not decoration.

Dark theme (M1 requirement): the same roles inverted. `paper.page` → `#0E1530`, `paper.card` → `#172141`, `ink.primary` → `#F3EBD8`, `accent.gold` → `#D9A93B`. Elevation is shown by surface steps, not shadows (see §4).

---

## 3. Typography (unslop; design:design-system)

Marathi (Devanagari) needs enough line height so that matras and upper marks are not clipped (unslop, Indic note).

| Family | Use |
|---|---|
| Noto Serif Devanagari | Page titles and module headings (devotional, bookish) |
| Noto Sans Devanagari | Body, UI labels, buttons |
| Noto Sans (Latin) | Numerals and English labels where needed |

Type scale (size / line-height / weight):

| Token | Size / LH | Weight | Use |
|---|---|---|---|
| `type.meta` | 12 / 18 | 400 | Captions, page counts |
| `type.caption` | 14 / 22 | 400 | Helper text |
| `type.body` | 16 / 28 | 400 | UI body |
| `type.readerBody` | 18 / 32 (adjustable 16–26 / 1.6–2.0) | 400 | Unicode reading mode |
| `type.nav` | 15 / 22 | 500 | Tab and nav labels |
| `type.title` | 24 / 34 | 500 | Screen titles |
| `type.display` | 32 / 42 | 500 | Module heroes |

Rules: weights 400 and 500 only (unslop). Sentence case, no tracked uppercase. Numbers (page numbers, counts) use tabular figures.

Reader settings (M1 requirement "adjustable font size and spacing") map to a slider for size and a segmented control for spacing (expokit components below).

---

## 4. Spacing and elevation (spacing-8pt-grid, elevation-shadows)

Spacing tokens (8pt grid; 4 and 12 only as half-steps):

`space.2 = 4`, `space.1h = 12`, `space.1 = 8`, `space.2x = 16`, `space.3 = 24`, `space.4 = 32`, `space.5 = 40`, `space.6 = 48`.

- Inside a control: 8–16. Related items: 8. Groups: 16–24. Sections: 32–48.
- Touch targets: ≥ 48 px. Control heights: 40 or 48.
- Card padding: 16 everywhere. List-row gaps: 8.

Elevation (tinted shadow colour `#0F1E4A`, never black):

| Level | Use | Shadow |
|---|---|---|
| 0 | Page, list rows | none |
| 1 | Cards | `0 3px 8px rgba(15,30,74,.08)` |
| 2 | Sticky headers, raised buttons | `0 2px 4px rgba(15,30,74,.10), 0 6px 16px rgba(15,30,74,.08)` |
| 3 | Menus, popovers | `0 2px 4px rgba(15,30,74,.10), 0 12px 32px rgba(15,30,74,.08)` |
| 4 | Bottom sheets, dialogs | `0 2px 6px rgba(15,30,74,.10), 0 20px 48px rgba(15,30,74,.10)` |

Dark theme: no shadows; use the surface step instead.

---

## 5. Iconography and icon motion (icon-motion)

- One line icon set, 24 px grid, stroke 1.5, muted when off and `accent.gold` when on.
- Animated icons only for real state changes, around 300–400 ms:

| Icon | Gesture (one sentence) |
|---|---|
| Granth vachan (book) | The top page turns over onto the stack. |
| Vrat / upasana (lamp) | The flame rises from the wick. |
| Stotra / aarti (bell) | The clapper swings once. |
| Bookmark | The ribbon drops into the page. |
| Done / read | The check stroke draws from start to end. |
| Ad-free (unlock) | The shackle lifts open. |

Rules: never scale from 0, no bounce, one progress value per icon, reduced motion shows the final icon with no movement.

---

## 6. Components (expokit, design-eng-workflows)

Use ExpoKit components where a match exists. Install with `npx @expokit/cli@latest add <name>` and keep them within these tokens.

| Need | Component (free) | Notes |
|---|---|---|
| Bottom navigation (8 modules, 5 visible + "more") | `bottom-nav` | Pair with icon-motion for selected icons. |
| Switch layout | `segmented-control` | पुस्तक / स्क्रोल layout choice in the Aa sheet. (The scans / Unicode mode toggle was removed in M2.20.) |
| Font size | `slider` | Range 16–26 px. |
| Line spacing | `stepper` | 1.6, 1.8, 2.0. |
| Reader settings, module filters | `bottom-sheet` | Level 4 elevation. |
| Bookmark / history lists | `list-item` | Rows with 8 gap. |
| Search | `search-bar` | Search within the book. |
| Progress | `progress` | Linear, gold, on reading progress. |
| Feedback | `toast` | Bookmark saved, restored. |
| Primary buttons | `button` | Hierarchy: one primary (gold) per screen. |
| Light/dark | `switch` | Theme toggle. |

Custom components (no ExpoKit equivalent): the text page viewer with page curl, the verified page-map indicator, and the ad-free unlock card.

Motion timing (design-eng-workflows and ui-motion):
- Tab and list interactions: 120–180 ms, colour or opacity.
- Sheets and menus: 200–300 ms, ease-out.
- Press feedback: scale 0.97 over 100–150 ms on the container, not inside the icon.
- Gesture-driven motion (page swipe, sheet drag): spring; everything else: timing.
- No motion on keyboard input or every page turn of a long read. Page turns are instant or a 150 ms fade.
- Reduced motion: keep colour and opacity, drop translate, scale and overshoot.

---

## 7. Navigation and back behaviour (back-navigation)

- **Back is one step.** Sheet → close it; reader settings → close; reader → module list; module list → home. Never jump several levels.
- **Non-home tab → Back → Home tab** before the app can close.
- **Home → Back** shows "Leave Sampurn Chaturmas?" with **Stay** as primary, and **Leave** as secondary.
- **Unsaved reader state:** nothing to discard in M2, but any future note or edit asks "Discard changes?" (Keep editing primary).
- **Restore place:** scroll position, selected tab, font size, layout, and last page are saved locally and restored after the app is killed.
- **Consistency:** the on-screen back arrow, the system back button and the edge swipe all do the same thing; predictive back supported on Android.

---

## 8. Marketing and store material (swiss-motion-film, hairline, react-bits)

- **Store screenshots and promo film (Swiss Motion Film):** 12-column grid, flat ivory page, one gold signal, snap-timed cuts at 120 BPM, no dissolves. Used only for promotional films.
- **Web companion (Hairline, React Bits):** at most one Hairline figure on the landing page (the figure shows a page turn or a bookmark, a concept that fits the book). React Bits: at most one hero effect, recoloured to the palette, with a reduced-motion fallback. Neither is used in the app.

---

## 9. Accessibility

- Text contrast ≥ 4.5:1 for body, ≥ 3:1 for large text and icons.
- Touch targets ≥ 48 px.
- Font size and spacing adjustable in the reader.
- Reduced motion respected everywhere.
- Marathi text is real Unicode, so screen readers can read it.

---

## 10. Open items

- Confirm the palette hex values against the physical cover (the cover photo is the source of truth).
- Confirm the Devanagari font licences (Noto is OFL) and any Vitthal-Rukmini artwork rights (M1 pending decision).
- Dark-theme values to be tested on device.
- Store-specific sizes to be set in M8.

---

## 11. Checklist

- [ ] Every colour is a token; gold appears at most twice per screen
- [ ] Every spacing is on the 8pt grid (4 and 12 as half-steps only)
- [ ] Elevation uses the level table; no black shadows; dark theme uses surfaces
- [ ] Icons follow the motion table; reduced motion verified
- [ ] Back behaviour matches §7 on every screen
- [ ] Hairline and React Bits used only on the web companion
