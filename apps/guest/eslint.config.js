import { createConfig } from '@resort3d/tooling/eslint';

// app: true forbids three and a static import of the 3D adapter (it must stay lazy, out of the initial bundle).
export default createConfig({ app: true, react: true });
