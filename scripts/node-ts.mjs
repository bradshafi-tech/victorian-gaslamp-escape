// Offline smoke tests on Node 24+ with native TypeScript stripping.
import { registerHooks } from 'node:module';
registerHooks({resolve(id, context, next) {
  return next(/^\.\.?\//.test(id) && !/\.(ts|js|mjs)$/.test(id) ? id + '.ts' : id, context);
}});

