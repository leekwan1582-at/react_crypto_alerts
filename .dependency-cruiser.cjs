/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Circular dependencies break module initialization and tree-shaking.',
      from: {},
      to: { circular: true }
    },
    {
      name: 'ui-cannot-import-pages',
      severity: 'error',
      comment: 'Shared UI components must stay pure and not depend on route/page modules.',
      from: { path: '^client/src/components' },
      to: { path: '^client/src/pages' }
    },
    {
      name: 'api-cannot-import-ui',
      severity: 'error',
      comment: 'API client modules must not depend on React UI components or pages.',
      from: { path: '^client/src/api' },
      to: { path: '^client/src/(components|pages)' }
    },
    {
      name: 'routes-cannot-import-repositories',
      severity: 'error',
      comment: 'Express routes must call services, not repositories directly.',
      from: { path: '^server/routes' },
      to: { path: '^server/repositories' }
    },
    {
      name: 'repositories-cannot-import-services-or-routes',
      severity: 'error',
      comment: 'Data-layer repositories must not depend on services or routes.',
      from: { path: '^server/repositories' },
      to: { path: '^server/(services|routes)' }
    },
    {
      name: 'no-orphans',
      severity: 'warn',
      comment: 'Dead code check: file is never imported from an entry point.',
      from: {
        orphan: true,
        pathNot: [
          '^client/src/main\\.jsx$',
          '^client/src/tests/',
          '\\.test\\.(js|jsx)$',
          '^server/index\\.js$',
          '^server/seed\\.js$',
          '^server/test/'
        ]
      },
      to: {}
    }
  ],
  options: {
    doNotFollow: {
      path: 'node_modules'
    }
  }
};
