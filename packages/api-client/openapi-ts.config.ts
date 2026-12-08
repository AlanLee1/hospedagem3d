import { defineConfig } from '@hey-api/openapi-ts';

// Types only: the runtime client is a thin fetch wrapper in src/client.ts typed with these.
export default defineConfig({
  input: '../../contracts/api/guest.openapi.yaml',
  output: { path: 'src/generated/guest', clean: true },
  plugins: ['@hey-api/typescript'],
});
