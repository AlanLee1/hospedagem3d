import { createConfig } from '@resort3d/tooling/eslint';

// three is allowed only inside src/three (the WebGL adapter); the rest of the package stays engine-free.
export default createConfig({ allowThreeIn: ['src/three/**', 'test/three*.test.ts'] });
