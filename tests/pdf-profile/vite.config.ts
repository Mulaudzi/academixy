import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react-swc';
import path from 'node:path';
export default defineConfig({root:path.resolve('tests/pdf-profile'),publicDir:false,plugins:[react()],resolve:{alias:[{find:'@',replacement:path.resolve('src')}]},build:{outDir:process.env.PDF_PROFILE_TEST_OUT,emptyOutDir:true}});
