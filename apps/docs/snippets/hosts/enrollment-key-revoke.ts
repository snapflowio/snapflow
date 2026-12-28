import { Snapflow } from '@snapflow/sdk';

const KEY_NAME = 'rack-a';

const snapflow = new Snapflow();

const { items: keys } = await snapflow.host.enrollmentKeys.list();

for (const key of keys.filter(({ name }) => name === KEY_NAME)) {
	await snapflow.host.enrollmentKey(key.id).revoke();
}
