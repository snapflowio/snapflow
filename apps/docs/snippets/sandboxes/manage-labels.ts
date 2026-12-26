import { Snapflow } from '@snapflow/sdk';

const SANDBOX_NAME = 'build-cache';
const LABELS = { team: 'platform', environment: 'development' };

const snapflow = new Snapflow();

const { labels } = await snapflow.sandbox(SANDBOX_NAME).setLabels(LABELS);
console.log(labels);
