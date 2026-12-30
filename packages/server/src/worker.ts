import { Worker } from 'node:worker_threads';

/** Starts a script of the server in another thread. It does not keep the process running. */
export function startWorker(script: URL, workerData: object): Worker {
  const options = { workerData, execArgv: ['--no-warnings'] };
  // In development the scripts are TypeScript, and tsx does not reach worker threads by itself.
  const worker = script.pathname.endsWith('.ts')
    ? new Worker(`import('tsx/esm/api').then(({ register }) => { register(); return import(${JSON.stringify(script.href)}); });`, { ...options, eval: true })
    : new Worker(script, options);
  worker.unref(); return worker;
}
/** Sends it something and waits for the answer, which keeps the process running meanwhile. Nothing if it ends first. One question at a time. */
export function ask<T>(worker: Worker, question: unknown): Promise<T | undefined> {
  return new Promise((ok) => {
    const done = (answer?: T) => { worker.off('message', done); worker.off('exit', ended); worker.unref(); ok(answer); }, ended = () => done();
    worker.ref(); worker.on('message', done); worker.on('exit', ended); worker.postMessage(question);
  });
}
