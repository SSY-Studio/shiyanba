import { registerHooks } from 'node:module';

// The shared .js files live outside this package's ESM scope.
const modules = new Set(['basketball-constants','protocol'].map(
  name => new URL(`../../shared/${name}.js`,import.meta.url).href,
));
registerHooks({
  resolve(specifier, context, nextResolve) {
    const result = nextResolve(specifier,context);
    return modules.has(result.url) ? { ...result,format:'module' } : result;
  },
});
