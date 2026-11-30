---
title: Gate Spatial and Persistent Motion on the User's Preference
impact: MEDIUM
impactDescription: respects OS reduced-motion settings across CSS, scroll, and canvas animations
tags: platform, accessibility, animation, motion, css
---

## Gate Spatial and Persistent Motion on the User's Preference

Movement, scaling, rotation, smooth scrolling, and physics loops can cause motion sickness. Opacity and color changes do not, and can stay enabled. Gate spatial and continuous motion on `prefers-reduced-motion` in both CSS and imperative JS.

**Incorrect (unconditional CSS spin/slide and unconditional smooth scroll):**

```css
.panel-enter {
  animation: slide-down 180ms ease-out;
}
```

```ts
element.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
```

**Correct (gated in CSS and checked via `matchMedia` in JS/canvas loops):**

```css
.panel-enter {
  animation: slide-down 180ms ease-out;
}

@media (prefers-reduced-motion: reduce) {
  .panel-enter {
    animation: none;
  }
}
```

```ts
const prefersReducedMotion =
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

element.scrollIntoView({
  behavior: prefersReducedMotion ? 'auto' : 'smooth',
  block: 'nearest',
});
```

- When an animation was the sole indicator of a busy or updated state (such as `.loader` or dice rolling in `DiceRollBoxTemplate`), keep a non-motion indicator alongside it (`role="status"` text, `aria-busy`, disabled button, or color/border state).
- Animate `opacity` and `transform` rather than layout properties (`height`, `top`, `margin`, `width`), and list explicit `transition-property` values instead of `transition: all`.
- Avoid global `* { animation-duration: 0.01ms !important }`: handle reduced motion per component/stylesheet (as in `src/global/styles.css` and `localAI.css`) so elements always settle cleanly in their final visible state.
- Code that awaits `animationend` or `transitionend` hangs if the animation is disabled; check `element.getAnimations().length === 0` and proceed immediately.
- Canvas/WebGL/physics animations (such as `DiceRollBoxTemplate`) must check `window.matchMedia('(prefers-reduced-motion: reduce)')` (and listen to its `change` event) to skip multi-frame motion and jump straight to the settled result.

Source: Modern Web Guidance, `motion` (Apache-2.0), adapted for React and plain CSS.
