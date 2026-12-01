# bun-plugin-react-native-testing-library

[![CI](https://github.com/andrew-bierman/bun-plugin-react-native-testing-library/actions/workflows/ci.yml/badge.svg)](https://github.com/andrew-bierman/bun-plugin-react-native-testing-library/actions/workflows/ci.yml)

Bun runtime plugin that makes [`@testing-library/react-native`](https://callstack.github.io/react-native-testing-library/) (RNTL) work under **`bun test`** with **zero Jest** and **zero Metro**.

Requires [Bun](https://bun.sh) `>=1.4.0`. Publishes TypeScript sources (no compile step) — Bun loads them directly.

## Install the fork

Run this from the app directory containing your `package.json`:

```sh
bun add --dev 'github:andrew-bierman/bun-plugin-react-native-testing-library#main'
```

Bun saves the dependency under `bun-plugin-react-native-testing-library`. Commit the app's `bun.lock` and use `bun install --frozen-lockfile` in CI. For an explicit pin, replace `main` with the full commit SHA from the fork. The npm package of the same name is published by upstream.

Keep the React and React Native versions supplied by your app or Expo SDK. The remaining test dependencies depend on the RNTL version:

| RNTL version | Renderer |
| --- | --- |
| 14.x | `test-renderer`, aligned to your React version |
| 13.3.3 | `react-test-renderer`, matching your React version exactly |

For example, in a React 19.2.8 app using RNTL 13:

```sh
bun add --dev @testing-library/react-native@13.3.3 react-test-renderer@19.2.8
```

The compatibility matrix exercises this pair with React Native 0.87.1. RNTL 13 renders synchronously. The quick-start example below also works with RNTL 13 because it awaits the render result.

## Quick start

Add a preload line to `bunfig.toml` (see also [`bunfig.example.toml`](bunfig.example.toml)):

```toml
[test]
preload = ["bun-plugin-react-native-testing-library/preload"]
```

Write RNTL tests as usual. **RNTL v14 is async** — prefer the render return value (Bun's CJS→ESM interop does not live-update the named `screen` export):

```tsx
import { test, expect } from "bun:test";

import { Text, View } from "react-native";
import { render, fireEvent } from "@testing-library/react-native";

test("hello", async () => {
  const screen = await render(
    <View>
      <Text>hi</Text>
    </View>,
  );
  expect(screen.getByText("hi")).toBeOnTheScreen();
});
```

Optional live `screen` helper if you need it:

```ts
import { getScreen } from "bun-plugin-react-native-testing-library/screen";
```

## Package exports

| Export | Path | Purpose |
| --- | --- | --- |
| `.` | `createReactNativePlugin` (default) | Plugin factory for advanced / custom preload |
| `./preload` | side-effect entry | Drop-in `bunfig.toml` preload (recommended) |
| `./screen` | `getScreen()` | Live RNTL `screen` accessor when the named export is stale |

Advanced usage without the preload entry:

```ts
import { plugin } from "bun";
import { createReactNativePlugin } from "bun-plugin-react-native-testing-library";

plugin(createReactNativePlugin({ platform: "ios", debug: true }));
```

## Compatibility

**Release law:** `bun check` is the only canonical release gate. A green run writes
`.compat-out/release-report.json` (gitignored) and prints `RELEASE READY: bun check passed`.
`check:full`, CI, and the release job all consume that same gate (they may only
add environment setup / OS / Bun version axes). Gate artifacts never update tracked files.

### Proven envelope (evidence-backed)

| Axis | Proven |
| --- | --- |
| Bun | `1.4.0` (minimum) and latest stable (CI macOS axis) |
| OS | Linux + macOS (`bun check` on both) |
| Platform resolution | `ios` and `android` (`RN_BUN_PLATFORM`) |
| react-native / react / test-renderer | Full clean-consumer matrix: **0.78 + React 19.0 + test-renderer 1.0**, **0.82 + 19.1 + 1.1**, **0.87 + 19.2 + 1.2**, **0.88 + 19.3 + 1.3**; light import jobs for intervening minors **0.79–0.86** |
| `@testing-library/react-native` | **13.3.3** (RN 0.87 / React 19.2), **14.0.0**, and **14.0.1** |
| Expo SDK | **SDK 57** (`test/real-world-expo`) and **SDK 58 / RN 0.88** (`test/real-world-expo58`) fixtures |
| Differential oracle | Deterministic RNTL traces under Bun plugin ≡ official RN Jest preset |

Pinned sandbox versions used for third-party shims: React **19.2.8**, RN **0.87.1**, RNTL **14.0.1**, test-renderer **1.2.x**.

Peer ranges in `package.json` advertise this envelope. If a matrix row fails, we narrow peers/README rather than skip the row.

No `jest`, `jest-expo`, or `metro` packages appear in this package's direct `dependencies` / `devDependencies` (Jest exists only inside the nested oracle fixture). Transitive peers may still pull `metro-runtime` (via `react-native`) and `jest-matcher-utils` (via RNTL).

### What this package does **not** claim

- Correctness of real native SDKs (camera, payments, biometrics hardware, Firebase servers, etc.)
- Pixel-perfect host rendering parity with iOS/Android
- That every app on npm will pass without additional shims — only the **catalogued** packages under `test/real-world/` / `test/real-world-expo/` with statuses in `.compat-out/coverage-manifest.json` after `bun check` (`behavioral` / `import-only` / `unsupported`)

## Options

Configure via `createReactNativePlugin(options)`, env vars, or optional `./rn-bun.config.ts` in the consumer cwd.

| Option | Env | Default | Description |
| --- | --- | --- | --- |
| `platform` | `RN_BUN_PLATFORM` | `"ios"` | Metro platform for `.ios` / `.android` / `.native` resolution |
| `assetExts` | — | png, jpg, … | Extensions stubbed as `{ uri, testUri, width, height, scale }` |
| `include` | — | `react-native` + a few `@react-native/*` | Absolute-path substrings eligible for Flow transform |
| `exclude` | — | babel/codegen tooling | Paths never transformed |
| `cacheDir` | `RN_BUN_CACHE_DIR` | `.rn-bun-cache` | Disk cache for Flow transforms |
| `debug` | `RN_BUN_DEBUG=1` | `false` | Log cache hits/misses and transform times |
| `window` | — | `{390,844,3,1}` | `Dimensions` / `useWindowDimensions` metrics |
| `strategy` | `RN_BUN_STRATEGY` | `"auto"` → `"namespace"` | How to intercept RN sources (see pitfall below) |
| `libraryMocks` | `RN_BUN_LIBRARY_MOCKS` | `"auto"` | Auto-register third-party library shims when packages resolve (`false` / comma-separated names to filter) |
| `disable` | — | `[]` | Registry shim names to skip entirely |
| `compat.shims` | — | `[]` | Project-local shims (see Extending below) |
| `compat.compatPackages` | — | `[]` | npm compat packages to load explicitly |

## Extending: your own library shims

When a native library has no built-in shim, add one in **one small file** — no fork, no package edits. Put it in `rn-bun.config.ts` at your app root:

```ts
// rn-bun.config.ts
import { defineShim } from "bun-plugin-react-native-testing-library";

export default {
  compat: {
    shims: [
      defineShim({
        name: "my-fancy-view",
        packages: ["react-native-fancy-view"], // activates only when installed
        provenance: "local",
        surface: "presentation", // or "behavioral" when the mock models native behavior
        targets: ["react-native-fancy-view"], // declared mock targets (conflict detection)
        register: () => {
          /* mock.module(...) your library's surface */
        },
      }),
    ],
  },
};
```

Registry semantics:

- Registration order is deterministic: built-ins (by `priority`), then npm compat packages, then your local shims.
- Two active shims claiming the same target is a startup error naming both, unless the later one sets `override: true` (or you `disable` one via `disable: ["name"]`).
- Programmatic embedders can call `registerCompat({ compat: { shims: [...] } })` from a custom preload instead of the config file.

See [`examples/local-shim/example-shim.ts`](examples/local-shim/example-shim.ts) for a complete shim.

## Diagnostics: `bun-rn-doctor`

```bash
bun run bun-rn-doctor            # audit (default): which shims are planned, which deps are uncovered
bun run bun-rn-doctor audit --json   # machine-readable report
bun run bun-rn-doctor scaffold react-native-fancy-view   # write rn-bun.shims/<pkg>.ts starter
```

The audit plans the registry exactly like the preload does but registers nothing, so its report matches what a real run activates. It reports:

- discovered compat packages and any load errors,
- every registry shim with its state (`planned` / `unavailable` / `disabled` / `filtered`) and reason,
- per-dependency coverage for React Native / Expo ecosystem deps,
- whether `jest-expo` native-module definitions are available as the official fallback.

Exit code is `1` when uncovered dependencies or broken compat packages are found; the report ends with the exact `scaffold` command for each gap.

## Third-party library compatibility

When a package is installed in the consumer, preload auto-registers a shim (`libraryMocks: "auto"`). Proven in [`test/real-world/`](test/real-world/) against the versions below. Per-library coverage verdicts live in [`docs/compatibility.md`](docs/compatibility.md).

Fail-closed scanners (`test/contract/deep-path-inventory.test.ts`, `test/contract/import-surface.test.ts`) walk the sandbox catalog: every deep `react-native/Libraries|src/...` import must be in `DEEP_PATHS`, every direct sandbox dependency must be catalogued (or infra-allowlisted), and every native surface must map to a registry shim. Coverage evidence is written to `.compat-out/coverage-manifest.json` by `bun check` (not committed).

| Library | Strategy | Version tested | Notes |
| --- | --- | --- | --- |
| `react-native-reanimated` | mutable JS fallback | 4.6.0 | Official mock is non-extensible; GH assigns `setGestureState` |
| `react-native-worklets` | JS fallback | 0.12.1 | `runOnJS` / `runOnUI` passthrough |
| `react-native-gesture-handler` | View root + official `lib/module/mocks/*` | 3.2.1 | Root always mocked (avoids `__DEV__` / native) |
| `react-native-safe-area-context` | official jest mock | 5.9.1 | |
| `react-native-screens` | View passthrough shim | 4.27.0 | `screensEnabled() => false` |
| `@react-navigation/*` | no shim (uses screens + safe-area) | 7.x | Needs `window.history` / `document` stubs (preload) |
| `@react-native-async-storage/async-storage` | official `./jest` | 3.1.1 | In-memory |
| `react-native-svg` | host-component shim | 15.15.5 | Real JS often hits Flow `typeof` under Bun |
| `@shopify/react-native-skia` | host-component fallback | 2.11.2 | CanvasKit WASM init is async; sync preload uses View hosts |
| `react-native-mmkv` | in-memory + hooks | 4.3.2 | Nitro path mocked |
| `react-native-webview` | View host shim | 14.0.1 | Platform entry unsupported under Bun |
| `react-native-linear-gradient` | View shim | 2.8.3 | `import { type }` in `.ios.js` rejected by Bun |
| `react-native-device-info` | constants fallback | 15.0.2 | Official mock needs `jest.fn` |
| `@react-native-community/netinfo` | in-memory connectivity | 11.4.1 | |
| `@react-native-clipboard/clipboard` | string model | 1.16.3 | |
| `@react-native-community/datetimepicker` | View host | 8.6.0 | |
| `@react-native-community/slider` | View host | 5.1.2 | |
| `@react-native-picker/picker` | View host + Item | 2.11.4 | |
| `@shopify/flash-list` | map-all-rows (like FlatList) | 2.2.0 | |
| `react-native-pager-view` | View host + `setPage` | 6.9.1 | |
| `lottie-react-native` | View host | 7.3.4 | |
| `react-native-fast-image` | Image host | 8.6.3 | |
| `react-native-permissions` | granted-by-default | 5.4.4 | |
| `react-native-localize` | constants | 3.6.1 | |
| `react-native-get-random-values` | `crypto.getRandomValues` | 1.11.0 | |
| `react-native-url-polyfill` | real JS | 3.0.0 | |
| `@react-native-masked-view/masked-view` | View host | 0.3.2 | |
| `react-native-keyboard-controller` | host + passthrough hooks | 1.20.7 | |
| `moti` | View host (`MotiView`) | 0.30.0 | |
| `react-native-modal` | real JS | 13.0.2 | |
| `@gorhom/bottom-sheet` | View host + provider | 5.2.8 | |
| `react-native-maps` / `video` / `image-picker` / `share` / `bootsplash` / `config` / `biometrics` / `vision-camera` | host / stub APIs | pinned in sandbox | Unit-test import/render only — not native SDK correctness |
| `react-native-keychain` | in-memory credentials | 10.0.0 | Behavioral model + canary |
| `@react-native-firebase/*` | shared app lifecycle stubs | 26.x | No real Firebase backend |
| `@react-native-google-signin/google-signin` / `@stripe/stripe-react-native` | stub APIs | pinned | |
| `react-native-paper` | no shim | 5.15.3 | |
| `i18next` / `react-i18next` | no shim | current | Pure JS |
| `zustand` / `@tanstack/react-query` / RTK / `react-hook-form` | no shim | current | Pure JS |

### Expo SDK 57

Proven in [`test/real-world-expo/`](test/real-world-expo/). Requires `expo-modules-core` (and optionally `jest-expo` for the native-module mock table).

| Library | Strategy | Notes |
| --- | --- | --- |
| `expo-modules-core` | jest-expo-compatible `requireNativeModule` + `globalThis.expo` polyfill | Auto-proxy when table/package mock missing |
| `expo-constants` / `expo-device` / `expo-application` / `expo-localization` | constants from `app.json` | |
| `expo-secure-store` / `expo-clipboard` / `expo-crypto` | in-memory / seeded | |
| `expo-file-system` | in-memory VFS (+ legacy API) | |
| `expo-sqlite` | `bun:sqlite` memory DBs | |
| `expo-image` / `expo-linear-gradient` / `expo-blur` / `@expo/vector-icons` / `expo-font` | host / Text shims | |
| `expo-camera` / `expo-location` / `expo-notifications` / `expo-image-picker` / `expo-sensors` / `expo-haptics` | granted permissions + deterministic models | |
| `expo-av` / `expo-audio` / `expo-splash-screen` / `expo-status-bar` / `expo-updates` / `expo-linking` | behavioral stubs | |
| `expo-web-browser` / `expo-auth-session` | stub / redirect helpers | |
| `expo-router` | real package + `testing-library` `renderRouter` | In-memory routes; file-based `app/` not required |

```bash
bun check                      # canonical release gate (fixtures → matrix → oracle → tests → walks → canaries)
bun run check:quick            # format + lint + typecheck + bun test (dev feedback only)
bun run check:full             # install + commitlint helper + bun check
bun test                       # contract/property/unit/meta + integration spawns — fail-fast
bun run test:real-world
bun run test:real-world-expo
bun run test:canaries          # deliberate sabotages must fail probes (temp copies under gate)
bun run test:walk              # fc.commands soak (root + sandbox)
bun run compat:matrix
bun run compat:oracle
bun run test:soak
```

Property / model-based tests use `fast-check` (`fc.commands` / `asyncModelRun` for stateful walks). Tune with `RN_BUN_FC_RUNS` / `RN_BUN_FC_SEED` / `RN_BUN_FC_PATH`.

## Architecture

```
bunfig preload
  → globals (__DEV__, IS_REACT_ACT_ENVIRONMENT, rAF, document/history, jest async timer shims)
  → mock.module("react-native") + DEEP_PATHS (Libraries/*)
  → registerLibraryMocks (auto-detect)
  → plugin(createReactNativePlugin)
       → onResolve: Metro platform extensions + optional rn-flow: rewrite
       → onLoad: Flow/Hermes transform (cached) + asset stubs
```

**Mocks are registered before the plugin.** On Bun 1.4.0, installing the runtime plugin first lets `onResolve` intercept `react-native` and bypass subsequent `mock.module` registrations.

**React is resolved from `process.cwd()`** inside the public-API mock so host components share the consumer's React copy (avoids "Invalid hook call" when this package is linked via `file:`).

## The node_modules `onLoad` pitfall (oven-sh/bun#10083)

Smoke probe result on Bun **1.4.0** (see `test/integration/smoke-onload-result.json`):

- A direct `onLoad` filter on `node_modules/**` **does fire**, but returned contents are **ignored** → empty/undefined exports (`Module {}` symptom).
- Bare package specifiers **do not** trigger runtime `onResolve` (`could_be_plugin` gate requires `.` or `:` in the specifier).
- Therefore this plugin:
  1. **Primary:** `mock.module("react-native")` (+ cwd-absolute path) providing a behaviour-minimal public API.
  2. **Residual:** `strategy: "namespace"` rewrite into `rn-flow:` + `onLoad` for deep Flow sources that still need transforming.
  3. Asset stubs + Metro platform resolution for **user** code.

## Known unsupported / stubbed surface

| Surface | Behaviour |
| --- | --- |
| Animated native driver | Forced off (`shouldUseNativeDriver` → `false`); JS driver only |
| Real `VirtualizedList` virtualization | Lists render all rows (map-style); fine for unit tests |
| Skia CanvasKit WASM | Sync preload uses host-component fallback |
| Named `import { screen }` live binding | Broken under Bun CJS→ESM; use `await render(...)` return or `getScreen()` |
| `jest.mock()` | Unsupported — use `mock.module` or `libraryMocks` |
| `userEvent` + fake timers | Prefer `fireEvent` in property loops; restore `jest.useRealTimers()` after userEvent |

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Unexpected typeof` / Flow parse errors from `react-native/index.js` | Preload not active, or plugin registered before mocks. Ensure `bunfig.toml` preload path resolves and you are on Bun ≥ 1.4.0 |
| Empty `Module {}` / undefined exports from RN | Do **not** rely on direct `onLoad` of `node_modules`. Keep `strategy` at `namespace`/`auto` and the public-API mock |
| `Invalid hook call` | Dual React copies — usually a `file:` link without cwd React resolution (fixed in this package); ensure the consumer has a single `react` |
| `` `render` function has not been called `` on `screen` | Use the return value of `await render(...)` or `getScreen()` |
| Matchers missing | Import from `@testing-library/react-native` (not `/pure`), or `expect.extend(require("…/matchers"))` |
| `window.history.state` / `document is not defined` | Ensure preload is active (stubs provided) |

## CI matrix note

Pin Bun in CI (this repo was verified on **1.4.0**). Re-run `test/integration/smoke-onload.test.ts` when upgrading Bun — if direct `onLoad` of `node_modules` starts returning transformed contents, you may set `RN_BUN_STRATEGY=direct`, but the public-API `mock.module` path remains the recommended default.

## Development

```bash
bun install
bun run check:full        # local replica of CI (except release)
bun run check             # format + lint + typecheck + all tests + canaries
bun test                  # fail-fast suite (includes real-world + expo spawns)
bun test --coverage
bun run verify-package    # npm pack integrity + publint
```

Property tests use `fast-check` (`fc.commands` / `asyncModelRun` for model-based walks; `RN_BUN_FC_RUNS`, default 40–100; `RN_BUN_FC_SEED` for replay).
`bun run test:canaries` applies deliberate sabotages to mocks and asserts focused probes fail.
`bun run test:walk` soaks the root + sandbox command walks.

## Releasing upstream

Publishing is fully automated. You never bump `version` or run `npm publish` by hand.

### How a release happens

1. Push or merge to `main`. Prefer [Conventional Commits](https://www.conventionalcommits.org/) so the bump is `feat` → minor / `fix` → patch / `BREAKING` → major; any other subject still publishes a patch.
2. CI runs commitlint, format/lint/typecheck, package verification, tests, and canaries.
3. If every gate is green, the release job seeds the npm package if it is missing, then [semantic-release](https://semantic-release.gitbook.io/) analyzes commits since the last git tag, bumps semver, publishes to npm, and creates a GitHub Release.

| Commit | Version bump |
| --- | --- |
| `fix: …` / `perf: …` | patch (`1.9.0` → `1.9.1`) |
| `feat: …` | minor (`1.9.0` → `1.10.0`) |
| `feat!: …` or `BREAKING CHANGE:` footer | major (`1.10.0` → `2.0.0`) |
| any other message on `main` (including Cursor-style subjects) | patch |

Examples:

```text
feat: add expo-router shim
fix: correct Flow transform cache key
feat!: rename createReactNativePlugin options

Refactor mock registration order   # still publishes a patch
```

PR titles must also follow Conventional Commits (enforced in CI). Prefer squash merges with a conventional title.

Local checks:

```bash
bun run check:full             # commitlint + quality + tests + canaries
# dry-run needs a GitHub token for API calls; CI publish uses Trusted Publishing (no NPM_TOKEN after seed)
bun run release:dry-run
```

`package.json` version is `0.0.0-development` on purpose — **git tags** (`v0.1.0`, …) are the source of truth.

### One-time setup (maintainers)

Do this once so CI can publish. Full checklist: **[docs/SECRETS.md](./docs/SECRETS.md)**.

1. **Create the package on npm (once), then Trusted Publishing.** If https://www.npmjs.com/package/bun-plugin-react-native-testing-library 404s:

   ```bash
   npm login --auth-type=web
   bun run npm:seed -- --yes
   ```

   npm does not email a publish code — complete 2FA in the browser or authenticator app.

   Alternatively, set a short-lived `NPM_TOKEN` Actions secret; the release job runs `bun run npm:seed -- --ci` and publishes `0.1.0`. Delete the token afterward.

   Then on [package Access](https://www.npmjs.com/package/bun-plugin-react-native-testing-library/access) → Trusted Publisher → GitHub Actions (`crvouga/bun-plugin-react-native-testing-library`, workflow `ci.yml`). Do **not** create an Automation / granular access token for steady-state CI.
2. Confirm GitHub Actions is enabled and can create releases (default `GITHUB_TOKEN` is enough with this workflow’s permissions). No long-lived `NPM_TOKEN` repo secret.
3. Ensure the baseline tag exists and is pushed: `v0.1.0` (semver continues from there; the next `feat` publishes `0.2.0`).

Validate the checklist anytime with `bun run secrets:doctor`.

After that, every green push to `main` updates npm automatically (`feat`/`fix`/`BREAKING` pick the bump; anything else is a patch).

## Provenance and attribution

This repository is a fork of [crvouga/bun-plugin-react-native-testing-library](https://github.com/crvouga/bun-plugin-react-native-testing-library) (MIT). The fork distributes from GitHub and retains upstream history. To bring in upstream fixes from a fork checkout:

```sh
# Once per clone
git remote add upstream https://github.com/crvouga/bun-plugin-react-native-testing-library.git

git switch -c sync-upstream origin/main
git fetch upstream main
git merge upstream/main
bun install --frozen-lockfile
bun check
```

Open the sync branch against the fork's `main` and preserve the merge ancestry when landing it. The existing [upstream compatibility PR](https://github.com/crvouga/bun-plugin-react-native-testing-library/pull/1) has its own branch.

Some compatibility shims and patterns may be ported from [Censkh/bun-test-react-native](https://github.com/Censkh/bun-test-react-native) (MIT, © James Waterhouse). Any ported file carries a header comment naming its source.

## License

MIT
