/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DeploymentOwnerKind } from '@snapflow/schemas/deployment/enums/deployment-owner-kind.enum';
import type { DeploymentOwner } from '../../deployment/types/deployment-owner.types';
import type { ServiceWorkloadOwner } from '../../service/utils/service-owner.util';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import type { PreviewDeployment } from '../entities/preview-deployment.entity';

type PreviewReference = Pick<PreviewDeployment, 'id'>;

export function previewDeploymentOwner({
	id,
}: PreviewReference): DeploymentOwner {
	return { kind: DeploymentOwnerKind.PREVIEW, id };
}

export function previewWorkloadOwner({
	id,
}: PreviewReference): ServiceWorkloadOwner {
	return { ownerKind: WorkloadOwnerKind.PREVIEW, ownerId: id };
}
