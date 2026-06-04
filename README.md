# react-hook-form #13455 — minimal reproduction

Controlled (`Controller`) fields stop responding after a `reset()` when the
Controller sits behind a memoization boundary and is not re-rendered by the
post-reset form-state update. Clicking the radio does nothing; the value never
changes.

Tracking issue: https://github.com/react-hook-form/react-hook-form/issues/13455

## Run

```bash
npm install
npm run dev   # http://localhost:5829
```

Click radio `b` or `c`. On `react-hook-form@7.77.0` the selection does not
move and the live value stays `a`. The on-page probe shows
`control._fields.choice` is `false`.

## Branches

- **`main`** — reproduces the bug.
- **`potential-patch-fix`** — same app, with a `patch-package` patch to
  `react-hook-form` that re-registers the field inside `useController`'s
  `onChange` when it is missing from `_fields`. The radios work again.

## Root cause

1. On mount the `Controller` registers `choice` into `control._fields` — but
   `useController` only registers as a **render-phase side effect**
   (`useRef(control.register(...))`, whose argument runs on every render). So a
   field re-registers only when its Controller re-renders.
2. The app calls `reset()` on mount (very common — syncing async defaults).
   `reset()` clears `control._fields` and `_names.mount`.
3. Since `v7.75.0` (PR #13398), `shouldRenderFormState` gates its main branch
   behind `isRoot`:
   ```js
   (isRoot && Object.keys(formState).length >= Object.keys(_proxyFormState).length)
   ```
   so a multi-key formState update like `reset()` no longer forces **named**
   `useFormState` subscribers (Controllers) to re-render. It still re-renders
   the root subscriber (`useForm().formState`), which is why `<App/>` itself
   re-renders.
4. The Controller here is behind `React.memo` (mirroring real component
   libraries — e.g. react-aria's `RadioGroup` memoizes its children), so it is
   skipped when `<App/>` re-renders. It never re-renders → never re-registers →
   `choice` stays absent from `_fields`.
5. RHF's internal `onChange` early-returns when `get(_fields, name)` is
   undefined, so the click is a no-op.

## Why minimal snacks didn't reproduce it

Without a memo boundary, the Controller happens to re-render on the post-reset
render (or when its watched value changes) and re-registers itself, masking the
bug. The boundary is essential — and it is present in virtually every real app
that uses a component library. Pre-`v7.75.0` it worked by luck, because the
reset's formState update re-rendered every named subscriber too.

## Possible fixes

- The patch on the `potential-patch-fix` branch: re-register in
  `useController`'s `onChange` if the field is missing from `_fields`
  (mirrors the now-closed PR #13463).
- Or, at the call site: `reset(values, { keepFieldsRef: true })`.
