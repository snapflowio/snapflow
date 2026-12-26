/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EnvironmentSummary } from '@snapflow/api-client';
import { pluralize } from '#lib/utils/text.ts';

type WorkloadCounts = Pick<EnvironmentSummary, 'sandboxCount' | 'serviceCount'>;

const COUNT_SEPARATOR = ' · ';

export function workloadCountsLabel({
	serviceCount,
	sandboxCount,
}: WorkloadCounts): string {
	return [
		pluralize(serviceCount, 'service'),
		pluralize(sandboxCount, 'sandbox', 'sandboxes'),
	].join(COUNT_SEPARATOR);
}

export function workloadsBlockingDeletion({
	serviceCount,
	sandboxCount,
}: WorkloadCounts): string | null {
	const kinds = [
		...(serviceCount > 0 ? ['services'] : []),
		...(sandboxCount > 0 ? ['sandboxes'] : []),
	];
	return kinds.length > 0 ? kinds.join(' and ') : null;
}
