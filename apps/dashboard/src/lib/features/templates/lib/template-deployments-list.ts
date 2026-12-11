/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Template, TemplateDeployment } from '@snapflow/api-client';
import * as z from 'zod';
import {
	type ResourceListSortAccessors,
	type ResourceListSortOption,
	sortColumnSchema,
	sortDirectionSchema,
} from '#lib/components/resource/resource-list.ts';
import { DEPLOYMENT_PHASE_LABEL } from '#lib/features/templates/lib/template-deployment-phase.ts';
import { matchesSearch } from '#lib/utils/text.ts';

export const DEPLOYMENT_SEARCH_PLACEHOLDER = 'Search deployments...';

const SORT_COLUMNS = ['name', 'template', 'phase', 'created'] as const;
type DeploymentSortColumn = (typeof SORT_COLUMNS)[number];

export interface DeploymentRow {
	deployment: TemplateDeployment;
	template: Template | undefined;
}

export const DEPLOYMENT_SORT_OPTIONS: readonly ResourceListSortOption<DeploymentSortColumn>[] =
	[
		{ id: 'name', label: 'Name' },
		{ id: 'template', label: 'Template' },
		{ id: 'phase', label: 'Phase' },
		{ id: 'created', label: 'Created' },
	];

export const DEPLOYMENT_SORT_ACCESSORS: ResourceListSortAccessors<
	DeploymentRow,
	DeploymentSortColumn
> = {
	name: (row) => row.deployment.name,
	template: (row) => templateName(row),
	phase: (row) => DEPLOYMENT_PHASE_LABEL[row.deployment.phase],
	created: (row) => row.deployment.createdAt,
};

export const deploymentsSearchSchema = z.object({
	search: z.string().catch(''),
	sort: sortColumnSchema(SORT_COLUMNS),
	dir: sortDirectionSchema,
});

export function templateName(row: DeploymentRow): string {
	return row.template?.presentation.name ?? row.deployment.templateId;
}

export function matchesDeployment(row: DeploymentRow, search: string): boolean {
	return matchesSearch(search, [
		row.deployment.name,
		row.deployment.address,
		templateName(row),
	]);
}
