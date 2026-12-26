/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { SettingsModule } from '../settings.module';
import { MaintenanceReconcileJob } from './jobs/maintenance-reconcile.job';
import { MaintenanceSchedulerService } from './services/maintenance-scheduler.service';

@Module({
	imports: [SettingsModule, DiscoveryModule],
	providers: [MaintenanceSchedulerService, MaintenanceReconcileJob],
})
export class SettingsSchedulerModule {}
