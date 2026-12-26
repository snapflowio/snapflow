/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type ProjectStatistics,
	ServiceKind,
	ServiceRuntimeState,
} from '@snapflow/api-client';

type ServiceCounts = ProjectStatistics['services'];

export function serviceTotal(services: ServiceCounts): number {
	return services.reduce((total, { count }) => total + count, 0);
}

export function countsByKind(services: ServiceCounts) {
	return Object.values(ServiceKind).map((kind) => ({
		kind,
		count: serviceTotal(services.filter((group) => group.kind === kind)),
	}));
}

export function countsByState(services: ServiceCounts) {
	return Object.values(ServiceRuntimeState)
		.map((state) => ({
			state,
			count: serviceTotal(
				services.filter(({ runtimeState }) => runtimeState === state)
			),
		}))
		.filter(({ count }) => count > 0)
		.toSorted((left, right) => right.count - left.count);
}
