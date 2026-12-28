/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { AbuseSchedulerModule } from '../abuse/scheduler/scheduler.module';
import { AuditSchedulerModule } from '../audit/scheduler/scheduler.module';
import { BackupSchedulerModule } from '../backup/scheduler/scheduler.module';
import { BillingSchedulerModule } from '../billing/scheduler/scheduler.module';
import { BuildSchedulerModule } from '../build/scheduler/scheduler.module';
import { DatabaseSchedulerModule } from '../database/scheduler/scheduler.module';
import { DeliverySchedulerModule } from '../delivery/scheduler/scheduler.module';
import { DeploymentSchedulerModule } from '../deployment/scheduler/scheduler.module';
import { AppDevelopmentModule } from '../development/development.module';
import { DomainSchedulerModule } from '../domain/scheduler/scheduler.module';
import { EgressSchedulerModule } from '../egress/scheduler/scheduler.module';
import { GitSourceSchedulerModule } from '../git-source/scheduler/scheduler.module';
import { IdempotencySchedulerModule } from '../idempotency/scheduler/scheduler.module';
import { LegalSchedulerModule } from '../legal/scheduler/scheduler.module';
import { LogSchedulerModule } from '../log/scheduler/scheduler.module';
import { MachineSchedulerModule } from '../machine/scheduler/scheduler.module';
import { MachineJobSchedulerModule } from '../machine-job/scheduler/scheduler.module';
import { MarketplaceSchedulerModule } from '../marketplace/scheduler/scheduler.module';
import { MetricSchedulerModule } from '../metric/scheduler/scheduler.module';
import { NetworkingSchedulerModule } from '../networking/scheduler/scheduler.module';
import { NotificationSchedulerModule } from '../notification/scheduler/scheduler.module';
import { NotificationChannelSchedulerModule } from '../notification-channel/scheduler/scheduler.module';
import { OrganizationSchedulerModule } from '../organization/scheduler/scheduler.module';
import { PreviewDeploymentSchedulerModule } from '../preview-deployment/scheduler/scheduler.module';
import { RetentionSchedulerModule } from '../retention/scheduler/scheduler.module';
import { SandboxSchedulerModule } from '../sandbox/scheduler/scheduler.module';
import { ScheduleSchedulerModule } from '../schedule/scheduler/scheduler.module';
import { ServiceSchedulerModule } from '../service/scheduler/scheduler.module';
import { ServiceBackupSchedulerModule } from '../service-backup/scheduler/scheduler.module';
import { SettingsSchedulerModule } from '../settings/scheduler/scheduler.module';
import { SettlementSchedulerModule } from '../settlement/scheduler/scheduler.module';
import { SnapshotSchedulerModule } from '../snapshot/scheduler/scheduler.module';
import { TaxSchedulerModule } from '../tax/scheduler/scheduler.module';
import { UsageSchedulerModule } from '../usage/scheduler/scheduler.module';
import { VerificationSchedulerModule } from '../verification/scheduler/scheduler.module';
import { VolumeSchedulerModule } from '../volume/scheduler/scheduler.module';
import { VolumeArchiveSchedulerModule } from '../volume-archive/scheduler/scheduler.module';
import { WorkloadSchedulerModule } from '../workload/scheduler/scheduler.module';
import { SchedulerStartupService } from './services/scheduler-startup.service';

@Module({
	imports: [
		ScheduleModule.forRoot(),
		AppDevelopmentModule,
		AbuseSchedulerModule,
		AuditSchedulerModule,
		BackupSchedulerModule,
		BillingSchedulerModule,
		BuildSchedulerModule,
		DatabaseSchedulerModule,
		DeliverySchedulerModule,
		DeploymentSchedulerModule,
		DomainSchedulerModule,
		GitSourceSchedulerModule,
		IdempotencySchedulerModule,
		LegalSchedulerModule,
		LogSchedulerModule,
		MachineSchedulerModule,
		MachineJobSchedulerModule,
		MarketplaceSchedulerModule,
		MetricSchedulerModule,
		NetworkingSchedulerModule,
		NotificationSchedulerModule,
		NotificationChannelSchedulerModule,
		OrganizationSchedulerModule,
		EgressSchedulerModule,
		PreviewDeploymentSchedulerModule,
		RetentionSchedulerModule,
		SandboxSchedulerModule,
		ScheduleSchedulerModule,
		WorkloadSchedulerModule,
		ServiceSchedulerModule,
		ServiceBackupSchedulerModule,
		SettingsSchedulerModule,
		SettlementSchedulerModule,
		SnapshotSchedulerModule,
		TaxSchedulerModule,
		UsageSchedulerModule,
		VerificationSchedulerModule,
		VolumeSchedulerModule,
		VolumeArchiveSchedulerModule,
	],
	providers: [SchedulerStartupService],
})
export class AppSchedulerModule {}
