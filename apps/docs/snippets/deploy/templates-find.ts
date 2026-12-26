import { Snapflow } from '@snapflow/sdk';

const SEARCH = 'blog';
const TEMPLATE_ID = 'ghost';

const snapflow = new Snapflow();

for (const template of await snapflow.templates.list({ search: SEARCH })) {
	console.log(template.id, template.name, template.version);
}

const ghost = await snapflow.template(TEMPLATE_ID).get();
console.log('Services:', ghost.services.join(', '));
for (const { serviceName, port } of ghost.domains) {
	console.log(`Domain for ${serviceName} on port ${port}`);
}
