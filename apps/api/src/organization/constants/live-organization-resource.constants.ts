/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';

export const LIVE_ORGANIZATION_RESOURCE = {
	PROJECTS: 'projects',
	SANDBOXES: 'sandboxes',
	WORKLOADS: 'workloads',
	SNAPSHOTS: 'snapshots',
	VOLUMES: 'volumes',
	MACHINES: 'machines',
	REGISTRIES: 'registries',
	SECRETS: 'secrets',
	EXPOSURES: 'exposures',
	DESTINATIONS: 'destinations',
	GIT_PROVIDERS: 'git_providers',
	SSH_KEYS: 'ssh_keys',
} as const;

export const LIVE_ORGANIZATION_RESOURCE_LABEL = {
	projects: 'projects',
	sandboxes: 'sandboxes',
	workloads: 'running apps or builds',
	snapshots: 'snapshots',
	volumes: 'volumes',
	machines: 'machines',
	registries: 'registries',
	secrets: 'secrets',
	exposures: 'exposures',
	destinations: 'backup destinations',
	git_providers: 'git providers',
	ssh_keys: 'SSH keys',
} as const satisfies Record<LiveOrganizationResource, string>;

export type LiveOrganizationResource =
	(typeof LIVE_ORGANIZATION_RESOURCE)[keyof typeof LIVE_ORGANIZATION_RESOURCE];

export const liveOrganizationResourceSchema = contract(
	'LiveOrganizationResource',
	z.enum(LIVE_ORGANIZATION_RESOURCE)
);

export const ACCOUNT_HAS_LIVE_RESOURCES_CODE = 'ACCOUNT_HAS_LIVE_RESOURCES';
export const ACCOUNT_OWNS_SHARED_ORGANIZATIONS_CODE =
	'ACCOUNT_OWNS_SHARED_ORGANIZATIONS';
export const ORGANIZATION_HAS_LIVE_RESOURCES_CODE =
	'ORGANIZATION_HAS_LIVE_RESOURCES';
