// babel-preset-expo already adds the Reanimated / worklets plugin when the package is installed.
// NativeWind needs its preset. If you ever add the Reanimated plugin by hand, it must be the last plugin.
module.exports = function (api) {
  api.cache(true);
  return {
    presets: [['babel-preset-expo', { jsxImportSource: 'nativewind' }], 'nativewind/babel'],
  };
};
