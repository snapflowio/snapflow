import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const PERIOD = '6h';

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

const { series } = await web.metrics.resources({ since: PERIOD });

for (const { container, replicaIndex, points } of series) {
	const latest = points.at(-1);
	if (!latest) continue;
	console.log(container, replicaIndex, latest.cpuPercent, latest.memoryBytes);
}

const { totals } = await web.metrics.requests({ since: PERIOD });
console.log(totals);
