/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { CronExpression } from '@nestjs/schedule';
import { ScheduledJob } from '../../../common/decorators/scheduled-job.decorator';
import { TemplateDeploymentReconcilerService } from '../../services/template-deployment-reconciler.service';

@Injectable()
export class TemplateDeploymentReconcileJob {
	constructor(
		private readonly reconciler: TemplateDeploymentReconcilerService
	) {}

	@ScheduledJob(CronExpression.EVERY_10_SECONDS, {
		name: 'reconcile-template-deployments',
	})
	reconcile(): Promise<void> {
		return this.reconciler.sweep();
	}
}
