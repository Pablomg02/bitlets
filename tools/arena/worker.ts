import { parentPort } from 'node:worker_threads';
import { run, type Job } from './play.ts';

parentPort!.on('message', (jobs: Job[]) => parentPort!.postMessage(jobs.map(run)));
