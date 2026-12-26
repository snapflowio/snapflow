import { Snapflow } from '@snapflow/sdk';

const PROJECT_NAME = 'shop';
const ENVIRONMENT_NAME = 'production';
const SERVICE_NAME = 'web';
const PREVIEW_LABEL = 'preview';
const PREVIEW_LIMIT = 5;

const snapflow = new Snapflow();

const web = snapflow
	.project(PROJECT_NAME)
	.environment(ENVIRONMENT_NAME)
	.service(SERVICE_NAME);

await web.application.update({
	isPreviewDeploymentsActive: true,
	previewLabels: [PREVIEW_LABEL],
	previewLimit: PREVIEW_LIMIT,
	previewRequireCollaboratorPermissions: true,
});

const { items } = await web.previews.list();

for (const preview of items) {
	console.log(preview.pullRequestNumber, preview.status, preview.url);
}
