// The build for React Native, which `npm run build` makes after the others: the same source without the import of `ws`. A phone has a
// global WebSocket, and Metro would follow the import into `ws` and stop at the modules of Node.js it needs. It is CommonJS so that Jest,
// which does not transform packages, can load it too.
import shared from './tsup.config.mjs'

export default {
    ...shared,
    entry: { 'index.react-native': 'src/index.ts' },
    format: ['cjs'],
    target: 'es2022',
    outDir: 'dist',
    esbuildOptions: options => {
        options.dropLabels = ['WS_PACKAGE']
    },
}
