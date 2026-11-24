import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react-swc';
import path from 'node:path';

const root=process.cwd();
export default defineConfig({
  root,
  plugins:[react()],
  resolve:{alias:{'@':path.resolve(root,'src')}},
  server:{host:'127.0.0.1',strictPort:true,fs:{allow:[root],deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/api/**','**/config/ftp*']}},
});
