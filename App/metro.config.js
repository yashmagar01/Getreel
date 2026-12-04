const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const projectRoot = __dirname;
const config = getDefaultConfig(projectRoot);

// ponytail: monorepo — resolve ../../shared/* (single token source, zero copies).
// Metro blocks files outside the root unless watched; node_modules stays App-local.
config.watchFolders = [path.resolve(projectRoot, "..", "shared")];
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, "node_modules")];

module.exports = withNativeWind(config, { input: "./global.css" });
