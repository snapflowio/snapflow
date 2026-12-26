/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { BillingResource } from '@snapflow/api-client';

const RESOURCE_KIND_LABEL = {
	service: 'Service',
	sandbox: 'Sandbox',
	volume: 'Volume',
	other: 'Other usage',
} as const satisfies Record<BillingResource['kind'], string>;

const DELETED_RESOURCE_NAME = {
	service: 'Deleted service',
	sandbox: 'Deleted sandbox',
	volume: 'Deleted volume',
	other: RESOURCE_KIND_LABEL.other,
} as const satisfies Record<BillingResource['kind'], string>;

const OTHER_USAGE_DETAIL = 'Not tied to a service, sandbox or volume';

export function billingResourceName({ kind, name }: BillingResource): string {
	return name ?? DELETED_RESOURCE_NAME[kind];
}

export function billingResourceDetail({
	kind,
	name,
	id,
	project,
}: BillingResource): string {
	if (kind === 'other') return OTHER_USAGE_DETAIL;
	return [
		RESOURCE_KIND_LABEL[kind],
		project && `Project ${project.name}`,
		name === null && id,
	]
		.filter(Boolean)
		.join(' · ');
}
