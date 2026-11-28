#!/usr/bin/env node
// Cross-platform production start (Windows cmd does not support `NODE_ENV=production node …`).
process.env.NODE_ENV = 'production';
await import('../dist-server/server.mjs');
