import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react-swc';
import path from 'node:path';
export default defineConfig({root:path.resolve('tests/autonomous/exports'),publicDir:false,plugins:[react()],resolve:{alias:{'@':path.resolve('src')}},build:{outDir:path.resolve(process.env.CHECKPOINT_ARTIFACT_DIR ?? 'storage/checkpoints/exports-build','exports-app'),emptyOutDir:false}});
