import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react-swc';
import path from 'node:path';
export default defineConfig({root:path.resolve('tests/resources'),publicDir:false,plugins:[react()],resolve:{alias:[{find:'@/components/dashboard/DashboardLayout',replacement:path.resolve('tests/resources/layout.tsx')},{find:'@',replacement:path.resolve('src')}]},build:{outDir:process.env.CHECKPOINT_ARTIFACT_DIR+'/resource-app',emptyOutDir:false}});
