import { Snapflow } from '@snapflow/sdk';

const snapflow = new Snapflow();

const standing = await snapflow.organization.quotaTier();

console.log('tier', standing.tier, 'next', standing.nextTier);
console.log('deposited in total', standing.lifetimeDepositMicroUsd);

for (const { tier, limits } of standing.tiers) {
	console.log(tier, limits.totalCpu, limits.totalMemory, limits.totalDisk);
}

const { quotaUsage } = await snapflow.organization.usage();

console.log('vCPUs', quotaUsage.currentCpuUsage, quotaUsage.totalCpuQuota);
