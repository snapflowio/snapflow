import { Snapflow } from '@snapflow/sdk';

const SANDBOX_ID = '<sandbox ID>';
const PORT = 8000;
const PREVIEW_TOKEN = '<token from share()>';

const snapflow = new Snapflow();

await snapflow.sandbox(SANDBOX_ID).preview(PORT).revoke(PREVIEW_TOKEN);
