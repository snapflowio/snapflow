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
import { DOMAIN_VERIFIER } from '../../constants/domain.constants';
import { DomainVerificationService } from '../../services/domain-verification.service';

@Injectable()
export class DomainVerificationJob {
	constructor(private readonly verification: DomainVerificationService) {}

	@ScheduledJob(DOMAIN_VERIFIER.expression, {
		name: DOMAIN_VERIFIER.name,
		exclusive: { leaseSeconds: DOMAIN_VERIFIER.lockTtlSeconds },
	})
	reconcile(): Promise<void> {
		return this.verification.reconcileDue();
	}
}
