/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Module } from '@nestjs/common';
import { AbuseModule } from './abuse/abuse.module';
import { AccountClosureModule } from './account-closure/account-closure.module';
import { AdminModule } from './admin/admin.module';
import { ApplicationModule } from './application/application.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { AutoDeployModule } from './auto-deploy/auto-deploy.module';
import { BackupModule } from './backup/backup.module';
import { BillingModule } from './billing/billing.module';
import { BillingUsageModule } from './billing/billing-usage.module';
import { ComposeModule } from './compose/compose.module';
import { DataExportModule } from './data-export/data-export.module';
import { DatabaseModule } from './database/database.module';
import { DeploymentModule } from './deployment/deployment.module';
import { DestinationModule } from './destination/destination.module';
import { AppDevelopmentModule } from './development/development.module';
import { DomainModule } from './domain/domain.module';
import { EgressModule } from './egress/egress.module';
import { EnvironmentModule } from './environment/environment.module';
import { EnvironmentRelocationModule } from './environment/environment-relocation.module';
import { GitProviderModule } from './git-provider/git-provider.module';
import { AppHttpModule } from './http/http.module';
import { IdempotencyModule } from './idempotency/idempotency.module';
import { InfraModule } from './infra/infra.module';
import { StartupLogModule } from './infra/logging/startup-log.module';
import { LegalModule } from './legal/legal.module';
import { LogModule } from './log/log.module';
import { MachineControlModule } from './machine/machine-control.module';
import { MarketplaceModule } from './marketplace/marketplace.module';
import { MarketplaceBrowseModule } from './marketplace/marketplace-browse.module';
import { MetricModule } from './metric/metric.module';
import { NetworkingModule } from './networking/networking.module';
import { EdgeService } from './networking/services/edge/edge.service';
import { PublicPortReservationService } from './networking/services/exposure/public-port-reservation.service';
import { NotificationModule } from './notification/notification.module';
import { NotificationRedisEmitterModule } from './notification/notification-redis-emitter.module';
import { NotificationChannelModule } from './notification-channel/notification-channel.module';
import { ObjectStorageModule } from './object-storage/object-storage.module';
import { OrganizationModule } from './organization/organization.module';
import { OrganizationEnforcementModule } from './organization/organization-enforcement.module';
import { PreviewDeploymentModule } from './preview-deployment/preview-deployment.module';
import { ProjectModule } from './project/project.module';
import { ProjectTransferModule } from './project-transfer/project-transfer.module';
import { RegistryModule } from './registry/registry.module';
import { SandboxModule } from './sandbox/sandbox.module';
import { ScheduleModule } from './schedule/schedule.module';
import { AppSchedulerModule } from './scheduler/scheduler.module';
import { ScheduledWorkDrainService } from './scheduler/services/scheduled-work-drain.service';
import { SecretsModule } from './secrets/secrets.module';
import { ServiceModule } from './service/service.module';
import { ServiceBackupModule } from './service-backup/service-backup.module';
import { SettingsModule } from './settings/settings.module';
import { SettlementModule } from './settlement/settlement.module';
import { SettlementMachineModule } from './settlement/settlement-machine.module';
import { SshKeyModule } from './ssh-key/ssh-key.module';
import { SupportAccessModule } from './support-access/support-access.module';
import { TagModule } from './tag/tag.module';
import { TaxModule } from './tax/tax.module';
import { TemplateModule } from './template/template.module';
import { UsageModule } from './usage/usage.module';
import { UserModule } from './user/user.module';
import { VerificationModule } from './verification/verification.module';
import { VolumeArchiveModule } from './volume-archive/volume-archive.module';
import { WebhookModule } from './webhook/webhook.module';
import { WorkloadModule } from './workload/workload.module';

const FEATURE_MODULES = [
	AbuseModule,
	AccountClosureModule,
	ApplicationModule,
	AuditModule,
	AuthModule,
	AutoDeployModule,
	BackupModule,
	BillingModule,
	BillingUsageModule,
	ComposeModule,
	DatabaseModule,
	DeploymentModule,
	DestinationModule,
	DomainModule,
	GitProviderModule,
	RegistryModule,
	EnvironmentModule,
	EnvironmentRelocationModule,
	IdempotencyModule,
	LegalModule,
	LogModule,
	MachineControlModule,
	MarketplaceModule,
	MarketplaceBrowseModule,
	MetricModule,
	DataExportModule,
	NetworkingModule,
	NotificationModule,
	NotificationChannelModule,
	ObjectStorageModule,
	OrganizationModule,
	OrganizationEnforcementModule,
	ProjectModule,
	ProjectTransferModule,
	AdminModule,
	EgressModule,
	SandboxModule,
	PreviewDeploymentModule,
	ScheduleModule,
	WorkloadModule,
	SecretsModule,
	ServiceModule,
	ServiceBackupModule,
	SettingsModule,
	SettlementModule,
	SettlementMachineModule,
	SshKeyModule,
	SupportAccessModule,
	TagModule,
	TaxModule,
	TemplateModule,
	UsageModule,
	UserModule,
	VerificationModule,
	VolumeArchiveModule,
	WebhookModule,
];

@Module({
	imports: [
		InfraModule,
		StartupLogModule,
		...FEATURE_MODULES,
		AppDevelopmentModule,
		AppHttpModule,
	],
})
export class ApiAppModule {}

@Module({
	imports: [
		InfraModule,
		StartupLogModule,
		...FEATURE_MODULES,
		AppDevelopmentModule,
		AppSchedulerModule,
		NotificationRedisEmitterModule,
	],
	providers: [ScheduledWorkDrainService],
})
export class WorkerAppModule {}

@Module({
	imports: [
		InfraModule,
		StartupLogModule,
		...FEATURE_MODULES,
		AppDevelopmentModule,
		AppHttpModule,
		AppSchedulerModule,
	],
	providers: [ScheduledWorkDrainService],
})
export class AllAppModule {}

@Module({
	imports: [InfraModule, AuthModule, UserModule],
	providers: [EdgeService, PublicPortReservationService],
})
export class CliAppModule {}
