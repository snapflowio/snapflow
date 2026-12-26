import { type DeploymentListItem, type Page, Snapflow } from '@snapflow/sdk';

const PAGE_SIZE = 50;

const snapflow = new Snapflow();

let page: Page<DeploymentListItem> | undefined =
	await snapflow.deployments.list({ limit: PAGE_SIZE });

while (page) {
	console.log(page.items.length, page.nextCursor);
	page = await page.nextPage();
}
