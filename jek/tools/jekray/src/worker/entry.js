/* The dev page's worker: the modules as they are, as a module worker (the built page runs its
   own script in a worker instead, see page/workers.js). The shim stands in for the page before
   anything loads, as it does there; started with ?script, it is a script's worker (page/script-worker.js).
   Messages that arrive while the modules load are kept and answered once they have (a message
   posted to a module worker still awaiting is lost). */
import { workerShim } from '../../../shared/worker/shim.js';
workerShim();
const early = [];
self.onmessage = e => early.push(e);
import('../worker-main.js').then(({ workerMain, scriptWorkerMain }) => { (/[?&]script\b/.test(self.location.search) ? scriptWorkerMain : workerMain)(); for (const e of early) self.onmessage(e); });
