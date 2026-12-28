/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';

export interface ServiceWorkloadOwner {
	ownerKind: WorkloadOwnerKind.SERVICE | WorkloadOwnerKind.PREVIEW;
	ownerId: string;
}

export function serviceOwner(serviceId: string): ServiceWorkloadOwner {
	return { ownerKind: WorkloadOwnerKind.SERVICE, ownerId: serviceId };
}
