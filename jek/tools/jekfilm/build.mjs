#!/usr/bin/env node
import { createBuild, standardWorker } from '../shared/build.mjs';

const app = createBuild(import.meta.url, { worker: standardWorker });
export const { PAGE, DEV_PAGE, MAIN, order, mainModule, devPage, build, scan, loadTimeStatements, lint } = app;
export const { WORKER_MAIN, workerModule } = app;
if (app.isMain) app.run();
