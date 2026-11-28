import { defineConfig } from 'vite';

// GitHub Pages のプロジェクトページは /egaki-logic/ 配下。本番ビルドだけベースパスを付ける。
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/egaki-logic/' : '/',
}));
