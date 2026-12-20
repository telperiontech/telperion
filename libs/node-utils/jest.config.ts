export default {
  displayName: 'node-utils',
  preset: '../../jest.preset.js',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  transform: {
    '^.+\.[tj]s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
  },
  // jose and marked ship ES modules only: compile them to CommonJS like the sources
  transformIgnorePatterns: ['/node_modules/(?!(\.pnpm/(jose|marked)@[^/]+/node_modules/)?(jose|marked)/)'],
  moduleFileExtensions: ['ts', 'js', 'html'],
  coverageDirectory: '../../coverage/libs/node-utils',
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/index.ts',
    '!src/**/*.spec.ts',
    '!src/**/*.test.ts',
  ],
  coverageReporters: ['text', 'json', 'html', 'lcov'],
};
