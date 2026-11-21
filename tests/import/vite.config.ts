import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react-swc';
import path from 'node:path';
export default defineConfig({root:path.resolve('tests/import'),publicDir:false,plugins:[react()],resolve:{alias:[{find:'@/components/dashboard/DashboardLayout',replacement:path.resolve('tests/import/layout.tsx')},{find:'@',replacement:path.resolve('src')}]},build:{outDir:process.env.IMPORT_TEST_OUT,emptyOutDir:true}});
