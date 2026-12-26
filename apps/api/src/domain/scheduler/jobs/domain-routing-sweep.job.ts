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
import { DOMAIN_ROUTING_SWEEP } from '../../constants/domain.constants';
import { DomainRoutingSweepService } from '../../services/domain-routing-sweep.service';

@Injectable()
export class DomainRoutingSweepJob {
	constructor(private readonly sweeps: DomainRoutingSweepService) {}

	@ScheduledJob(DOMAIN_ROUTING_SWEEP.expression, {
		name: DOMAIN_ROUTING_SWEEP.name,
		exclusive: { leaseSeconds: DOMAIN_ROUTING_SWEEP.lockTtlSeconds },
	})
	sweep(): Promise<void> {
		return this.sweeps.sweep();
	}
}
