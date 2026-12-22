import { defineConfig } from 'vite';
import { demo } from './backend/prova.mjs';
import { localContest } from './backend/yerel.mjs';

export default defineConfig({
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  plugins: [{
    name: 'kaplan-prova',
    configureServer(server) {
      server.middlewares.use('/api/prova', demo);
      server.middlewares.use('/api/yarisma', localContest());
    }
  }]
});
