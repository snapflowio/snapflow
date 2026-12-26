import { randomUUID } from 'node:crypto';
import { Snapflow } from '@snapflow/sdk';

const VOLUME_NAME = 'shop-uploads';
const VOLUME_SIZE_GIB = 10;

const snapflow = new Snapflow();

const idempotencyKey = randomUUID();
const settings = { name: VOLUME_NAME, sizeGiB: VOLUME_SIZE_GIB };

const created = await snapflow.volumes.create(settings, { idempotencyKey });
const replayed = await snapflow.volumes.create(settings, { idempotencyKey });
console.log(created.id === replayed.id);

await snapflow.volume(created.id).delete();
