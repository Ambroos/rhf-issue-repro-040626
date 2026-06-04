import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Random non-default port (default 5173 is in use elsewhere).
export default defineConfig({
  plugins: [react()],
  server: { port: 5829, strictPort: true },
});
