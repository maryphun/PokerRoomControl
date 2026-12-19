import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [{
    name: 'app-build-time',
    apply: 'build',
    transformIndexHtml() {
      return [{ tag: 'meta', attrs: { name: 'app-build', content: String(Date.now()) } }];
    },
  }],
});
