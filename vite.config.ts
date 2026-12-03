import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Relative base so the build works on GitHub Pages under /<repo>/ without configuration.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { rolldownOptions: { input: ['index.html', 'lite/index.html'] } },
})
