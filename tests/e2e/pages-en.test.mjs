/** 和 pages.test.mjs 一样，测的是英文版 */
process.env.E2E_LANG = 'en';
await import('./pages.test.mjs');
