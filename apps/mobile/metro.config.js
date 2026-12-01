const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, "../..");

const config = getDefaultConfig(projectRoot);

config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(workspaceRoot, "node_modules"),
];
config.resolver.extraNodeModules = {
  "@sportsapp/shared": path.resolve(workspaceRoot, "packages/shared"),
  "@sportsapp/ui-tokens": path.resolve(workspaceRoot, "packages/ui-tokens"),
};

module.exports = withNativeWind(config, { input: "./global.css" });
