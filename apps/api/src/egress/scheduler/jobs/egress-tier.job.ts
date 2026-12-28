/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { ScheduledJob } from '../../../common/decorators/scheduled-job.decorator';
import { EGRESS_TIER_SWEEP } from '../../constants/egress-tier.constants';
import { EgressTierService } from '../../services/egress-tier.service';

@Injectable()
export class EgressTierJob {
	constructor(private readonly egressTiers: EgressTierService) {}

	@ScheduledJob(EGRESS_TIER_SWEEP.expression, {
		name: EGRESS_TIER_SWEEP.jobName,
	})
	evaluateEgressTiers(): Promise<void> {
		return this.egressTiers.sweep();
	}
}
