import { Snapflow } from '@snapflow/sdk';

const SECRET_ID = '0f6c2d4e-8a1b-4c3d-9e5f-7a8b9c0d1e2f';
const NEW_DESCRIPTION = 'Key for the model API, production';

const snapflow = new Snapflow();
const secret = snapflow.secret(SECRET_ID);

const current = await secret.get();
const updated = await secret.update(current, { description: NEW_DESCRIPTION });
console.log(updated.name, updated.description);

await secret.delete(updated);
