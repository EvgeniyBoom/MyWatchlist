// Run: npm test
const {defineConfig}=require('@playwright/test');
module.exports=defineConfig({
  testDir:'tests',timeout:30000,retries:process.env.CI?1:0,reporter:process.env.CI?'list':'line',
  use:{baseURL:'http://localhost:8790',trace:'off',colorScheme:'dark'},
  webServer:{command:'node tests/serve.js',url:'http://localhost:8790/index.html',reuseExistingServer:!process.env.CI},
});
