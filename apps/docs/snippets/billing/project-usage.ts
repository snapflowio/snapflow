import { Snapflow } from '@snapflow/sdk';

const FROM = '2026-11-01T00:00:00.000Z';
const TO = '2026-12-01T00:00:00.000Z';

const snapflow = new Snapflow();

const report = await snapflow.billing.projectUsage({ from: FROM, to: TO });

console.log('total', report.totalMicroUsd);
console.log('sandboxes outside projects', report.sandboxesMicroUsd);
console.log('other charges', report.otherMicroUsd);

for (const { project, totalMicroUsd, environments } of report.projects) {
	console.log(project?.name ?? 'deleted project', totalMicroUsd);
	for (const { environment, services } of environments) {
		for (const { service, totalMicroUsd } of services) {
			console.log(' ', environment?.name, service?.name, totalMicroUsd);
		}
	}
}
