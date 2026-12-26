/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { QBFilterQuery } from '@mikro-orm/postgresql';
import type { ProjectScope } from '../../organization/utils/project-scope.util';
import type { Volume } from '../entities/volume.entity';

export type VolumeFilter = QBFilterQuery<Volume>;

function unsetOrIn(
	property: 'environmentId' | 'serviceId',
	ids: ReadonlySet<string> | null
): VolumeFilter[] {
	return ids === null
		? []
		: [{ $or: [{ [property]: null }, { [property]: { $in: [...ids] } }] }];
}

export function visibleVolumeFilter(scope: ProjectScope): VolumeFilter {
	if (scope.unrestricted) return {};
	const granted = [...scope.grants].map(
		([projectId, { environmentIds, serviceIds }]): VolumeFilter => ({
			$and: [
				{ projectId },
				...unsetOrIn('environmentId', environmentIds),
				...unsetOrIn('serviceId', serviceIds),
			],
		})
	);
	return { $or: [{ projectId: null }, ...granted] };
}
