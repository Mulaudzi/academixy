import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';
const baseURL='http://127.0.0.1:8095';
const artifacts=process.env.CHECKPOINT_ARTIFACT_DIR??'/artifacts';
if(process.env.ACADEMIXY_CHECKPOINT!=='isolated-synthetic-v1')throw new Error('Run Playwright through the isolated Docker checkpoint; no host server is used');
export default defineConfig({
  testDir:'./tests',fullyParallel:false,workers:1,retries:0,forbidOnly:true,timeout:90000,
  outputDir:path.join(artifacts,'playwright-results'),
  reporter:[['list'],['json',{outputFile:path.join(artifacts,'playwright-results.json')}],['junit',{outputFile:path.join(artifacts,'playwright-results.xml')}],['html',{outputFolder:path.join(artifacts,'playwright-report'),open:'never'}]],
  use:{baseURL,trace:'retain-on-failure',screenshot:'only-on-failure',video:'retain-on-failure'},
  projects:[{name:'chromium',use:{...devices['Desktop Chrome'],launchOptions:{executablePath:'/usr/bin/chromium'}}},{name:'firefox',use:{...devices['Desktop Firefox']}},{name:'webkit',use:{...devices['Desktop Safari']}}],
});
