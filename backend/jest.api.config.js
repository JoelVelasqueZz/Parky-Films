// Pruebas de la API contra una base temporal. Se ejecutan con: npm run test:api
module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/__tests__/api/**/*.test.js'],
  globalSetup: './src/__tests__/api/preparar-base.js',
  testTimeout: 20000
};
