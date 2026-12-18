#!/usr/bin/env node
import { createBuild } from '../shared/build.mjs';

const app = createBuild(import.meta.url, {
  baseStyle: 'jekray/style.css',
});
export const { PAGE, DEV_PAGE, MAIN, order, mainModule, devPage, build, scan, loadTimeStatements, lint } = app;
if (app.isMain) app.run();
