# Migrating Jest suites to Bun

The plugin preloads React Native mocks and adds Jest APIs used by RNTL and library mocks. The [Jest contract tests](../test/contract/jest-compat.test.tsx) exercise factories, fake timers, snapshots, and module state.

## What just works

- `jest.fn()`, `jest.spyOn()`, `mockImplementation`/`mockReturnValue` on mock functions.
- `jest.useFakeTimers()` + `jest.advanceTimersByTimeAsync()` (shimmed; see `jest-compat: timers` tests).
- `jest.setSystemTime()`, `jest.getRealSystemTime()`.
- `jest.requireActual()` and `jest.requireMock()` resolve from the calling file. Capture real exports before installing a mock.
- `jest.mock(path, factory)` — delegates to bun's module mocking; the factory is applied.
- Snapshot testing (`toMatchSnapshot`), including React render trees.
- RNTL `render`/`fireEvent`/`waitFor`, `screen` via the render return value.

## Differences

| Jest behavior | Under Bun | Test |
| --- | --- | --- |
| `jest.mock(path)` without a factory automocks | Throws with guidance: pass a factory, or use `mock.module(path, factory)` from `bun:test`. A silent automock would hide real failures. | `bare jest.mock (no factory) fails loudly` |
| `jest.resetModules()` clears the module registry | No bun equivalent (the registry is not resettable). Throws with the fix: split isolated suites into separate files, or re-register modules with `mock.module`. | `resetModules fails loudly` |
| Module state resets between tests when combined with `resetModules` | Module state persists per file. Use separate `bun test` processes for suites that need a fresh module registry. | `module state persists` |
| `jest.mock` calls are hoisted above imports | Register the mock in a preload or use a dynamic import after registration. Static imports are evaluated before the test body. | covered by the factory delegation test |
| Fake timers advance `setImmediate` | `setImmediate` stays real under bun's fake timers (bun default). Use `setTimeout`-based waits or advance with `advanceTimersByTimeAsync`. | timers tests |
| Named `screen` export stays fresh | Async RNTL `render()` means the re-exported `screen` can go stale; prefer the render return value or `getScreen()` from `.../screen`. | documented in README Quick start |
| Snapshot serialization | Bun's snapshot format is Jest-compatible for trees; regenerated snapshots may differ in formatting. Review `--update-snapshots` diffs once on first migration. | `RN render snapshot writes and matches` |

## Partial mocks

Read and copy the real exports before calling `jest.mock`. Bun cannot bypass an active module mock through `jest.requireActual`.

```ts
import { mock } from "bun:test";

const actual = { ...require("./api") };
mock.module("./api", () => ({ ...actual, save: mock(async () => undefined) }));
const { save } = await import("./api");
```

## App setup and module mappings

```toml
[test]
preload = ["bun-plugin-react-native-testing-library/preload", "./test/bun.setup.ts"]
```

Keep the app's Jest setup files for Jest. Move portable setup into `test/bun.setup.ts` and import test hooks from `bun:test`. Register app-specific mocks in that preload before importing the app. For package substitutions, use `mock.module` with the app's test entry or stub as the factory result. For example, map `axios` to the app's existing fetch-backed stub if the Jest config does so. Preserve the default and named exports your app uses. For MSW with `setupServer`, register `listen`, `resetHandlers`, and `close` in `beforeAll`, `afterEach`, and `afterAll` respectively.

Translate file mappings from Jest's `moduleNameMapper` into `compilerOptions.paths`. A separate `tsconfig.bun.json` can extend the app config and put platform candidates first. Keep the other aliases from the base config when overriding `paths`.

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "baseUrl": ".",
    "paths": {
      "@/*": [
        "./src/*.ios.tsx",
        "./src/*/index.ios.tsx",
        "./src/*.native.tsx",
        "./src/*/index.native.tsx",
        "./src/*"
      ]
    }
  }
}
```

```sh
bun test --tsconfig-override ./tsconfig.bun.json
```

Add suffix and extension combinations used by the app. For Android, use Android candidates and set `RN_BUN_PLATFORM=android` for the preload. Bun resolves bare aliases before the runtime plugin can apply its relative-import platform search.

## Unistyles

Unistyles 3 ships its own Jest mock. If the app already uses it, either import `react-native-unistyles/mocks` in the app's Bun preload or register it as a local shim to make it visible to the doctor. Register it only once. This was verified with Unistyles 3.9.0, RNTL 13.3.3, and Bun 1.4.4.

```ts
import { defineShim } from "bun-plugin-react-native-testing-library";

export default {
  compat: {
    shims: [
      defineShim({
        name: "unistyles-test-mocks",
        packages: ["react-native-unistyles", "react-native-unistyles/mocks"],
        targets: ["react-native-unistyles", "react-native-unistyles/reanimated", "react-native-nitro-modules"],
        surface: "presentation",
        register() {
          require("react-native-unistyles/mocks");
        },
      }),
    ],
  },
};
```

The package mock replaces Nitro Modules for Unistyles' own calls. If the app uses other Nitro-backed libraries, use an app-owned shim with the surfaces exercised by those tests.

Run `bun run bun-rn-doctor audit --json` from the app to see which shims are planned and which dependencies still need coverage.
