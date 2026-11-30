---
title: Where content-visibility Helps, and the Size Hint It Needs
impact: MEDIUM
impactDescription: avoids slower first paint and scrollbar jumps from misapplied content-visibility
tags: platform, rendering, css, content-visibility, layout
---

## Where content-visibility Helps, and the Size Hint It Needs

Read together with `rendering-content-visibility`, which introduces the property. This rule covers where to apply it in `magic-box` (such as long tool catalogs or tall below-the-fold sections) and what breaks without a size hint.

**Incorrect (applied to above-the-fold cards without an intrinsic size):**

```css
.box-card {
  content-visibility: auto;
}
```

Off-screen cards collapse to `0px` height so the scrollbar jumps as the user scrolls, while cards inside the initial viewport pay extra visibility bookkeeping before first paint.

**Correct (below-the-fold or long off-screen sections only, paired with `contain-intrinsic-size`):**

```css
.below-fold-section {
  content-visibility: auto;
  contain-intrinsic-size: auto none auto 280px;
}
```

- Apply `content-visibility: auto` only to sizable, self-contained subtrees that start below the initial viewport (long secondary lists, collapsed/off-screen detail blocks). Never apply it to the primary input card or the first screenful of output cards.
- Always pair it with `contain-intrinsic-size` using `auto` so the browser estimates height before first render and remembers the measured height afterward, preventing layout shift when scrolling back up.
- Skip tiny rows with only a few DOM nodes (for example, a simple two-span row); containment overhead outweighs any skipped paint.
- Content inside `content-visibility: auto` remains searchable via browser find-in-page and accessible to screen readers, and unsupported environments ignore the property cleanly without fallback code.

Source: Modern Web Guidance, `defer-rendering-heavy-content`, `interactions-in-complex-layouts` (Apache-2.0).
