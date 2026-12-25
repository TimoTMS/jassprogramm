import { viteSingleFile } from 'vite-plugin-singlefile';
import { defineConfig } from 'vitest/config';

// Alles landet in einer einzigen HTML-Datei, die auch ohne Server per Doppelklick läuft.
export default defineConfig({
  plugins: [viteSingleFile()],
  test: { include: ['tests/**/*.test.ts'] },
});
