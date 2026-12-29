const fs = require('node:fs');
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.sourceExts = [...(config.resolver.sourceExts ?? []), 'cjs'];
config.resolver.unstable_enablePackageExports = false;
const workspacePackagesPath = path.resolve(__dirname, '../../packages');
const workspacePackageEntrypoints = new Map([
  ['@afyattude/api-client', 'api-client'],
  ['@afyattude/clinical-math', 'clinical-math'],
  ['@afyattude/shared-types', 'shared-types'],
  ['@afyattude/ui-tokens', 'ui-tokens'],
]);

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (
    moduleName === 'react' ||
    moduleName.startsWith('react/') ||
    moduleName === 'react-native' ||
    moduleName.startsWith('react-native/')
  ) {
    const mobileOrigin = path.join(__dirname, 'package.json');
    if (context.originModulePath !== mobileOrigin) {
      return context.resolveRequest(
        { ...context, originModulePath: mobileOrigin },
        moduleName,
        platform,
      );
    }
  }

  const packageName = workspacePackageEntrypoints.get(moduleName);
  if (packageName) {
    const distPath = path.join(workspacePackagesPath, packageName, 'dist/index.js');
    const srcPath = path.join(workspacePackagesPath, packageName, 'src/index.ts');
    return {
      type: 'sourceFile',
      filePath: fs.existsSync(distPath) ? distPath : srcPath,
    };
  }

  const packagePath = path.relative(workspacePackagesPath, context.originModulePath);
  if (
    !packagePath.startsWith('..') &&
    !path.isAbsolute(packagePath) &&
    moduleName.startsWith('.') &&
    moduleName.endsWith('.js')
  ) {
    const sourcePath = path.resolve(
      path.dirname(context.originModulePath),
      moduleName.slice(0, -3),
    );
    for (const extension of ['.ts', '.tsx']) {
      const filePath = `${sourcePath}${extension}`;
      if (fs.existsSync(filePath)) {
        return { type: 'sourceFile', filePath };
      }
    }
  }

  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
