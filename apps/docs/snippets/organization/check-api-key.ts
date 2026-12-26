import { Snapflow } from '@snapflow/sdk';

const snapflow = new Snapflow();

const user = await snapflow.users.me();
console.log(user.email);
