---
name: ink-tui
description: Develop and modify the Ink-based terminal UI in the packages/quickstart/ package
version: '0.4'
---

# Ink TUI Skill

This skill covers building and modifying the interactive terminal user interface in `packages/quickstart/`. The TUI is built with Ink (React for CLIs), @inkjs/ui, and nanostores for state management.

## Core Architecture

The TUI follows a **reactive session-driven pattern**: the rendered screen derives from session state. Business logic updates state through store setters, and the router determines which screen to display.

### Central Components

- **WizardSession** (`packages/quickstart/src/ui/lib/session.ts`) — Source of truth for wizard state
- **`$session` / `store`** (`packages/quickstart/src/ui/store.ts`) — Nanostores atom plus explicit setters
- **WizardRouter** (`packages/quickstart/src/ui/router.ts`) — State-machine navigation using transition map
- **ScreenContainer** (`packages/quickstart/src/ui/components/ScreenContainer.tsx`) — Root layout orchestrating screens
- **Screen Registry** (`packages/quickstart/src/ui/screen-registry.tsx`) — Factory mapping ScreenId to components

## Adding a Screen

1. Create subdir in `packages/quickstart/src/ui/screens/` with component + barrel `index.ts` + collocated slice files (`telemetry-events.ts`, `log-messages.ts`, `actions.ts` as needed)
2. Add a `ScreenId` entry in `packages/quickstart/src/ui/lib/session.ts`
3. Register the mapping in `packages/quickstart/src/ui/screen-registry.tsx`
4. Add transitions in `packages/quickstart/src/ui/lib/screen-transitions.ts`
5. Add a label in `packages/quickstart/src/ui/lib/wizard-steps.ts`

No other files need changes.

## Adding Store State

For state that affects screen resolution:

1. Add field to `WizardSession` interface
2. Add its default in `createSession()` (same file)
3. Add a setter to `store` in `store.ts` that calls `updateSession()`

## Layout & UI

### Components (`packages/quickstart/src/ui/components/`)

Reusable building blocks: `MainLayout`, `ScreenContainer`, `TitleBar`, `TaskList`, etc. No barrel — import files directly.

### Theme (`packages/quickstart/src/ui/theme/`)

Split into `colors.ts`, `icons.ts`, `layout.ts`, re-exported via `ui/styles.ts`. Exports: `Colors`, `Icons`, `Emoji`, `HAlign`, `VAlign`. Import from `styles.ts` for consistent styling.

## Key Dependencies

```
ink                   # Terminal React renderer (Yoga Flexbox)
react                 # Peer dependency
@inkjs/ui             # Select, TextInput, Spinner, ProgressBar,
                      # ConfirmInput, MultiSelect, Badge, StatusMessage
```

**Avoid** standalone `ink-text-input`, `ink-select-input` — use `@inkjs/ui` instead.

## Ink Rendering Model

| Browser       | Ink Terminal                              |
| ------------- | ----------------------------------------- |
| `<div>`       | `<Box>`                                   |
| `<span>`      | `<Text>`                                  |
| CSS/className | Direct props (`flexDirection`, `padding`) |
| `onClick`     | `useInput()` hook                         |
| Window size   | `useStdout().stdout.{columns,rows}`       |
| Layout        | Flexbox via `flexDirection`               |

## Rules

- No product knowledge in the TUI — domain logic belongs in the Confidence Skill / MCP tools
- Use `ScreenId` enum values, never raw strings for screen identification
- All state mutations go through `store` setters
- Use `Colors` and `Icons` from `styles.ts` for consistent theming
- Screens navigate with `useNavigation(ScreenId.X)`, not a `router` prop
- Prefer `@inkjs/ui` components over custom implementations
- Use named functions in `useEffect`, not arrow functions — e.g. `useEffect(function autoAdvance() { ... }, [deps])`
- Use `HAlign` / `VAlign` enums from `styles.ts` instead of raw alignment strings (`'flex-start'`, `'center'`, `'flex-end'`)
