/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Module } from '@nestjs/common';
import { TemplateModule } from '../template.module';
import { TemplateDeploymentReconcileJob } from './jobs/template-deployment-reconcile.job';

@Module({
	imports: [TemplateModule],
	providers: [TemplateDeploymentReconcileJob],
	exports: [TemplateModule],
})
export class TemplateSchedulerModule {}
