const path = require('path');
const webpack = require('webpack');

/**
 * NestJS CLI passes its base options as the first argument. We extend them
 * to:
 *   - target Node and produce a single bundled CommonJS file
 *   - prepend the Node shebang so `dist/main.js` is directly executable
 *   - resolve the same `@/...` path aliases declared in tsconfig.json
 *   - ignore optional Nest dependencies that aren't installed (microservices,
 *     websockets, etc.) to avoid spurious "Module not found" errors at bundle
 *     time
 */
module.exports = function (options) {
  const aliasBase = path.resolve(__dirname, 'src');

  return {
    ...options,
    target: 'node',
    devtool: 'source-map',
    // Keep __dirname/__filename as their real runtime paths — `lore install-skill`
    // resolves the bundled `skill/` directory relative to dist/main.js via __dirname.
    // Default webpack behavior with target:'node' mocks them to '/'.
    node: {
      __dirname: false,
      __filename: false,
    },
    output: {
      ...options.output,
      filename: 'main.js',
    },
    resolve: {
      ...(options.resolve || {}),
      extensions: [...((options.resolve && options.resolve.extensions) || []), '.ts', '.js'],
      alias: {
        ...(options.resolve && options.resolve.alias),
        '@/shared/domain': path.join(aliasBase, 'shared/domain/index.ts'),
        '@/shared/contracts': path.join(aliasBase, 'shared/contracts/index.ts'),
        '@/shared/infrastructure': path.join(aliasBase, 'shared/infrastructure/index.ts'),
        '@/modules/manifest': path.join(aliasBase, 'modules/manifest/index.ts'),
        '@/modules/search': path.join(aliasBase, 'modules/search/index.ts'),
        '@/modules/notes': path.join(aliasBase, 'modules/notes/index.ts'),
        '@/modules/audit': path.join(aliasBase, 'modules/audit/index.ts'),
        '@/modules/dataset-setup': path.join(aliasBase, 'modules/dataset-setup/index.ts'),
        '@/modules/skill-install': path.join(aliasBase, 'modules/skill-install/index.ts'),
        '@': aliasBase,
      },
    },
    plugins: [
      ...(options.plugins || []),
      new webpack.BannerPlugin({
        banner: '#!/usr/bin/env node',
        raw: true,
      }),
      new webpack.IgnorePlugin({
        checkResource(resource) {
          const lazyImports = [
            '@nestjs/microservices',
            '@nestjs/microservices/microservices-module',
            '@nestjs/websockets',
            '@nestjs/websockets/socket-module',
            'cache-manager',
            'class-validator',
            'class-transformer',
            'class-transformer/storage',
          ];
          if (!lazyImports.includes(resource)) return false;
          try {
            require.resolve(resource);
          } catch {
            return true;
          }
          return false;
        },
      }),
    ],
  };
};
