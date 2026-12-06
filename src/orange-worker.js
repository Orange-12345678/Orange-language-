// The worker thread that runs an Orange program for the `orange` command.
import { workerData, parentPort } from 'node:worker_threads';
import { runOrangeProgram } from './orange-run.js';

runOrangeProgram(workerData).then(
  (result) => parentPort.postMessage({ result }),
  (e) => { console.error(e); parentPort.postMessage({ result: 1 }); },
);
