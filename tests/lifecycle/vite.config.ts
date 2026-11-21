import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react-swc';
import path from 'node:path';
export default defineConfig({root:path.resolve('tests/lifecycle'),publicDir:false,plugins:[react()],resolve:{alias:{'@':path.resolve('src')}},build:{outDir:process.env.CHECKPOINT_ARTIFACT_DIR+'/lifecycle-app',emptyOutDir:false}});
