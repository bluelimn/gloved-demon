import { defineConfig } from 'vitest/config';
import { inkPlugin } from './ink-plugin.ts';

// 화면과 무관한 규칙(대본 진행·저장·조사 등)만 테스트한다. 대본은 빌드와 같은 ink 변환기로 읽는다.
export default defineConfig({
  plugins: [inkPlugin()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
