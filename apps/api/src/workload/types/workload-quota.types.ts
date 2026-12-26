/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { OrganizationQuotaDto } from '../../organization/dto/organization-quota.dto';
import type { EffectiveOrganizationLimits } from '../../organization/types/organization-limits.types';
import type { WorkloadResourceAmounts } from '../../organization/utils/organization-usage.util';

export interface WorkloadQuotaRequest {
	organizationLimits: EffectiveOrganizationLimits;
	usage: WorkloadResourceAmounts;
	ephemeral: boolean;
	excludeWorkloadIds?: readonly string[];
	replicas?: number;
	quota?: OrganizationQuotaDto | null;
	gpuEnabled?: boolean;
}
