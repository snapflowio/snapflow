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
import { CUSTOM_DOMAIN_RECONCILER } from '../../../custom-domain/constants/custom-domain.constants';
import { CustomDomainReconcilerService } from '../../../custom-domain/services/custom-domain-reconciler.service';

@Injectable()
export class CustomDomainReconcilerJob {
	constructor(
		private readonly customDomainReconcilerService: CustomDomainReconcilerService
	) {}

	@ScheduledJob(CUSTOM_DOMAIN_RECONCILER.expression, {
		name: CUSTOM_DOMAIN_RECONCILER.name,
		waitForCompletion: true,
	})
	reconcileDue(): Promise<void> {
		return this.customDomainReconcilerService.reconcileDue();
	}
}
