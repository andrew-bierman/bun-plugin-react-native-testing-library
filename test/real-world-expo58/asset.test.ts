import { expect, test } from "bun:test";
import { registerRootComponent } from "expo";
import { Asset } from "expo-asset";

test("Expo asset entry loads with its transformer side effect", () => {
  expect(registerRootComponent).toBeFunction();
  const uri = "https://example.com/icon.png";
  expect(Asset.fromURI(uri).uri).toBe(uri);
});
