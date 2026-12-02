import { defineConfig } from 'vite';
import { resolve } from 'path';
import dts from 'vite-plugin-dts';

export default defineConfig({
  plugins: [
    dts({
      include: ['src/lib.ts', 'src/SignState.ts', 'src/SignStateBuffer.ts'],
      outDir: 'dist-lib',
      rollupTypes: true,
    }),
  ],
  build: {
    outDir: 'dist-lib',
    emptyOutDir: true,
    lib: {
      entry: resolve(__dirname, 'src/lib.ts'),
      name: 'SignStateAlgebra',
      formats: ['es', 'cjs'],
      fileName: (format) =>
        format === 'es' ? 'sign-state-algebra.es.js' : 'sign-state-algebra.cjs',
    },
    sourcemap: true,
    minify: 'esbuild',
  },
});
