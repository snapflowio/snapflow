import { Snapflow } from '@snapflow/sdk';

const SANDBOX_NAME = 'build-cache';

const snapflow = new Snapflow();

await snapflow.sandbox(SANDBOX_NAME).delete();
