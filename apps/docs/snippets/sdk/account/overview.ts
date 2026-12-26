import { Snapflow } from '@snapflow/sdk';

const snapflow = new Snapflow();

const me = await snapflow.users.me();
console.log(me.name, me.email, me.emailVerified);

const limits = await snapflow.organization.limits();
console.log(limits.maxCpuPerWorkload, limits.maxMemoryPerWorkload);

for (const request of await snapflow.organization.quotaIncreaseRequests.list()) {
	console.log(request.status, request.requestedCpu, request.decisionReason);
}
