import { Snapflow } from '@snapflow/sdk';

const KEY_NAME = 'rack-a';
const SECONDS_PER_DAY = 86_400;
const LIFETIME_DAYS = 7;

const snapflow = new Snapflow();

const key = await snapflow.host.enrollmentKeys.create(KEY_NAME, {
	singleUse: false,
	expiresIn: LIFETIME_DAYS * SECONDS_PER_DAY,
});
console.log(key.installCommand);

const { items: keys } = await snapflow.host.enrollmentKeys.list();
for (const { name, singleUse, machineCount, expiresAt } of keys) {
	console.log(name, singleUse, machineCount, expiresAt);
}

await snapflow.host.enrollmentKey(key.id).revoke();
