/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const SDK_PAGE_SOURCES: Readonly<Record<string, readonly string[]>> = {
	'sdk/client': ['client.ts'],
	'sdk/pagination': ['core/pagination.ts'],
	'sdk/waiting-and-cancellation': ['core/followable.ts'],
	'sdk/projects': [
		'paas/projects.ts',
		'paas/environments.ts',
		'paas/variables.ts',
		'paas/tags.ts',
	],
	'sdk/services': [
		'paas/services/',
		'paas/environment-services.ts',
		'paas/templates.ts',
		'paas/git-providers.ts',
		'paas/destinations.ts',
		'paas/ssh-keys.ts',
	],
	'sdk/deployments': [
		'paas/deployments.ts',
		'paas/schedules.ts',
		'paas/backups.ts',
		'paas/volume-archives.ts',
		'paas/domains.ts',
	],
	'sdk/webhooks': ['webhooks/'],
	'sdk/account': ['account/'],
	'sdk/sandboxes': ['sandbox/'],
	'sdk/process': ['process/'],
	'sdk/files': ['file-system/'],
	'sdk/git-and-code': ['toolbox/'],
	'sdk/computer-use': ['computer-use/'],
	'sdk/snapshots': ['snapshot/', 'image/'],
	'sdk/storage-and-secrets': ['volumes.ts', 'secrets.ts', 'registries.ts'],
	'sdk/marketplace': ['marketplace/'],
	'sdk/billing-and-settlement': ['billing/', 'settlement/', 'wallet/'],
	'troubleshooting/errors': ['errors/'],
};
