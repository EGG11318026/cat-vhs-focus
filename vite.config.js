import { defineConfig } from 'vite';

export default defineConfig({
  base: '/cat-vhs-focus/',
  server: {
    host: true,
    port: 5173,
    open: false,
  },
});
