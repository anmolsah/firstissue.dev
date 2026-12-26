---
title: "Do a Keyboard-Only Accessibility Check Before Opening a Frontend PR"
description: "Walk through a menu or dialog using only Tab, Shift+Tab, Enter, Space, and Escape, compare focus order, and summarize your findings for reviewers."
readTime: "7 min read"
updated: "2026-12-26"
difficulty: "Beginner"
order: 32
---

## Why Test Without a Mouse

Many people navigate the web using a keyboard, switch device, or screen reader instead of a pointer. A component that looks fine on hover can still be unusable if keyboard users cannot reach it, see where focus is, or close it cleanly.

Running a five-minute keyboard pass before you open a frontend pull request catches focus bugs early and gives reviewers concrete evidence of what you checked.

### Key Terms

- **Keyboard focus:** The single interactive element currently receiving keyboard input.
- **Focus indicator (focus ring):** The visible outline or highlight showing which element currently has focus.
- **Focus order:** The sequence in which interactive controls receive focus when pressing `Tab` (forward) and `Shift+Tab` (backward).
- **Focus trap:** A bug where focus cannot leave a section of the page—or an intentional pattern inside a modal dialog that keeps `Tab` inside the dialog until you press `Escape` or close it.

---

## Core Keys to Test

Keep your mouse or trackpad untouched during the pass and test these five interactions:

| Key | Expected Role |
| --- | --- |
| `Tab` | Moves focus forward to the next interactive control |
| `Shift+Tab` | Moves focus backward to the previous interactive control |
| `Enter` | Activates links, submits forms, and triggers buttons or menu items |
| `Space` | Activates buttons, toggles checkboxes, and opens menus or dialogs |
| `Escape` | Closes an open menu, popover, or modal dialog and returns focus to its trigger |

---

## Worked Example: Checking a Sample Settings Dialog

Suppose you updated a **"Delete draft"** confirmation dialog triggered from a card toolbar on a fictional notes app (`/notes/14`).

### 1. Write Down Expected Focus Order First

Before testing, list the sequence you expect:

1. `Tab` lands on the **Delete draft** trigger button with a visible focus ring.
2. Pressing `Enter` or `Space` opens the confirmation dialog and moves focus inside it (for example, to the **Cancel** button or dialog close button).
3. Pressing `Tab` cycles through **Close (×)** -> **Cancel** -> **Confirm delete**, and wraps back inside the modal without reaching links behind the backdrop.
4. Pressing `Shift+Tab` walks through the same controls in reverse order.
5. Pressing `Escape` closes the dialog **without** deleting the draft and returns focus to the **Delete draft** trigger button.

### 2. Compare Expected vs. Observed Focus Order

Run the pass in your browser and record what actually happened:

| Step | Key | Expected Focus | Observed Focus | Status |
| --- | --- | --- | --- | --- |
| 1 | `Tab` | **Delete draft** button | **Delete draft** button (outline visible) | Pass |
| 2 | `Space` | Dialog opens; focus moves to **Cancel** | Dialog opens; focus moves to **Cancel** | Pass |
| 3 | `Tab` | **Confirm delete** button | **Confirm delete** button | Pass |
| 4 | `Tab` | Wraps to **Close (×)** inside dialog | Focus jumped to footer link behind backdrop | Fail |
| 5 | `Shift+Tab` | Moves backward inside dialog | Returned to **Confirm delete** | Pass |
| 6 | `Escape` | Dialog closes; focus returns to **Delete draft** | Dialog closed; focus reset to `document.body` | Fail |

**Expected result after fixing both issues:** Every row in the table matches the expected column, focus remains inside the dialog while it is open, and pressing `Escape` returns the visible focus ring directly to the **Delete draft** button.

> [!TIP] Check the Active Element in DevTools
> If you lose track of where focus went, open the browser console and run `document.activeElement` right after pressing `Tab` or `Escape`. Seeing `<body>` usually means focus was dropped when an element unmounted.

---

## Recovering from a Common Mistake

**Common mistake:** Closing a dialog or menu on `Escape`, but letting focus drop to the top of the page (`<body>`) because the trigger button was never refocused. Keyboard users then have to press `Tab` dozens of times to get back to where they were.

**How to recover:**

1. Keep a ref to the trigger element (or capture `document.activeElement` right before opening the dialog).
2. When the dialog closes via `Escape` or the **Cancel** button, call `triggerRef.current?.focus()` after the dialog closes.
3. Re-test step 5 (`Escape`) and confirm `document.activeElement` points to the **Delete draft** button and the focus indicator is visible.

---

## Example Note for Your Pull Request

Include a concise summary in your PR description so reviewers know exactly what you verified:

```markdown
### Keyboard accessibility check
- Tested on `/notes/14` in Chromium and Firefox without a mouse.
- Verified `Tab` and `Shift+Tab` reach **Delete draft**, stay inside the open dialog, and display a visible focus ring on every control.
- Verified `Enter` and `Space` open the dialog and activate **Cancel** and **Confirm delete**.
- Verified `Escape` closes the dialog without deleting and restores focus to **Delete draft**.
```

---

## What Keyboard Testing Alone Cannot Establish

A clean keyboard pass is necessary, not sufficient. It **cannot** by itself confirm:

- **Screen-reader names, roles, and states:** Whether an icon-only button has an accessible label, or whether `aria-expanded`, `aria-pressed`, or live announcements work in assistive technology.
- **Color contrast and visual clarity:** Whether text, borders, and focus rings meet contrast ratios in light and dark themes.
- **Zoom, reflow, and reduced motion:** Whether the layout remains readable at 200% zoom or respects `prefers-reduced-motion`.
- **Touch targets and pointer ergonomics:** Whether controls are large enough and spaced cleanly on touchscreens.

> [!WARNING] Never Claim Full Accessibility Compliance from One Check
> State specifically what you tested (for example, "verified keyboard navigation and focus return") rather than claiming the page is "100% accessible."

---

## Further Reading

- [W3C WAI-ARIA Authoring Practices Guide (APG): Dialog (Modal) Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)
- [W3C WAI-ARIA Authoring Practices Guide (APG): Menu Button Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/)
- [WCAG 2.1 Understanding Success Criterion 2.1.1: Keyboard](https://www.w3.org/WAI/WCAG21/Understanding/keyboard.html)
- [WCAG 2.1 Understanding Success Criterion 2.4.3: Focus Order](https://www.w3.org/WAI/WCAG21/Understanding/focus-order.html)
- [WCAG 2.1 Understanding Success Criterion 2.4.7: Focus Visible](https://www.w3.org/WAI/WCAG21/Understanding/focus-visible.html)
