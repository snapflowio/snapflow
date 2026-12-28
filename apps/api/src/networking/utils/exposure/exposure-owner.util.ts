/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Workload } from '../../../workload/entities/workload.entity';
import { WorkloadOwnerKind } from '../../../workload/enums/workload-owner-kind.enum';
import type { Exposure } from '../../entities/exposure.entity';

export type ExposureOwner = Pick<
	Exposure,
	'ownerKind' | 'sandboxId' | 'serviceId' | 'previewDeploymentId'
>;

export function exposureOwner(
	workload: Pick<Workload, 'ownerKind' | 'ownerId'>
): ExposureOwner {
	const owner: ExposureOwner = {
		ownerKind: workload.ownerKind,
		sandboxId: null,
		serviceId: null,
		previewDeploymentId: null,
	};
	switch (workload.ownerKind) {
		case WorkloadOwnerKind.SANDBOX:
			return { ...owner, sandboxId: workload.ownerId };
		case WorkloadOwnerKind.SERVICE:
			return { ...owner, serviceId: workload.ownerId };
		case WorkloadOwnerKind.PREVIEW:
			return { ...owner, previewDeploymentId: workload.ownerId };
		case WorkloadOwnerKind.SPOT_CHECK:
		case WorkloadOwnerKind.BUILD:
			return owner;
	}
}

export function exposureEdgeServiceId(
	exposure: Pick<Exposure, 'serviceId' | 'previewDeploymentId'>
): string | null {
	return exposure.serviceId ?? exposure.previewDeploymentId;
}
