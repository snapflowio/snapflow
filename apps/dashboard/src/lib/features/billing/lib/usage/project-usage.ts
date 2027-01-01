/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	BillingProjectUsage,
	BillingProjectUsageReport,
} from '@snapflow/api-client';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import { pluralize } from '#lib/utils/text.ts';
import AppWindowTerminal from '~icons/keyline-icons/app-window-terminal-two-tone';
import Folder from '~icons/keyline-icons/folder-two-tone';
import Receipt from '~icons/keyline-icons/receipt-two-tone';

export const SANDBOXES_ROW_ID = 'sandboxes';
export const OTHER_ROW_ID = 'other';
const DELETED_ROW_PREFIX = 'deleted-';

export const OTHER_CHARGES_DESCRIPTION =
	'Charges that do not belong to a service or sandbox, such as volumes no service uses and snapshot builds.';

const DELETED_PROJECT_LABEL = 'Deleted project';
export const DELETED_ENVIRONMENT_LABEL = 'Deleted environment';
export const DELETED_SERVICE_LABEL = 'Deleted service';
const DETAIL_SEPARATOR = ' · ';

export interface ProjectUsageRow {
	id: string;
	name: string;
	detail: string;
	icon: IconComponent;
	totalMicroUsd: string;
	usage: BillingProjectUsage | null;
}

function projectRow(
	usage: BillingProjectUsage,
	index: number
): ProjectUsageRow {
	const services = usage.environments.flatMap(
		(environment) => environment.services
	);
	const sandboxes = usage.environments.flatMap(
		(environment) => environment.sandboxes
	);
	return {
		id: usage.project?.id ?? `${DELETED_ROW_PREFIX}${index}`,
		name: usage.project?.name ?? DELETED_PROJECT_LABEL,
		detail: [
			pluralize(services.length, 'service'),
			pluralize(sandboxes.length, 'sandbox', 'sandboxes'),
		].join(DETAIL_SEPARATOR),
		icon: Folder,
		totalMicroUsd: usage.totalMicroUsd,
		usage,
	};
}

export function projectUsageRows({
	projects,
	sandboxesMicroUsd,
	otherMicroUsd,
}: BillingProjectUsageReport): ProjectUsageRow[] {
	return [
		...projects.map(projectRow),
		{
			id: SANDBOXES_ROW_ID,
			name: 'Sandboxes outside projects',
			detail: 'Sandboxes without an environment',
			icon: AppWindowTerminal,
			totalMicroUsd: sandboxesMicroUsd,
			usage: null,
		},
		{
			id: OTHER_ROW_ID,
			name: 'Other charges',
			detail: 'Not tied to a service or sandbox',
			icon: Receipt,
			totalMicroUsd: otherMicroUsd,
			usage: null,
		},
	].filter(({ usage, totalMicroUsd }) => usage || Number(totalMicroUsd) > 0);
}
