import { Snapflow } from '@snapflow/sdk';

const MACHINE_ID = '6f1c9a52-3d4b-4e8f-9a1b-2c3d4e5f6a7b';

const snapflow = new Snapflow();

await snapflow.machine(MACHINE_ID).revokeIdentity();
