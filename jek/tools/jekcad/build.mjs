#!/usr/bin/env node
import { createBuild, standardWorker } from '../shared/build.mjs';
export { isShared, layerPath } from '../shared/lint.mjs';

const app = createBuild(import.meta.url, {
  baseStyle: 'jekray/style.css',
  worker: standardWorker,
});
export const { PAGE, DEV_PAGE, MAIN, order, mainModule, devPage, build, scan, loadTimeStatements, lint } = app;
export const { WORKER_MAIN, workerModule } = app;
if (app.isMain) app.run();
