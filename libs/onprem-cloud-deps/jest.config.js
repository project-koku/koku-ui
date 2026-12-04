/** @type {import('jest').Config} */
module.exports = {
  clearMocks: true,
  fakeTimers: {
    enableGlobally: true,
  },
  maxWorkers: process.env.JEST_MAX_WORKERS || '50%',
  moduleDirectories: ['node_modules', '<rootDir>/src'],
  moduleNameMapper: {
    '\\.(css|scss)$': 'identity-obj-proxy',
  },
  preset: 'ts-jest',
  roots: ['<rootDir>/src'],
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  testEnvironment: 'jsdom',
  transform: {
    '^.+\\.(ts|js)x?$': [
      '@swc/jest',
      {
        $schema: 'http://json.schemastore.org/swcrc',
        jsc: {
          parser: { jsx: true, syntax: 'typescript', tsx: true },
          transform: { react: { runtime: 'automatic' } },
        },
      },
    ],
  },
  transformIgnorePatterns: [
    'node_modules/(?!(@patternfly/react-core/src|@patternfly/react-icons/dist/esm|@patternfly/react-component-groups/dist/esm))',
  ],
};
