export const shims = [
  {
    name: "probe-package-shim",
    packages: ["react"],
    register() {
      Object.assign(globalThis, { __compatPkgProbe: true });
    },
  },
];
