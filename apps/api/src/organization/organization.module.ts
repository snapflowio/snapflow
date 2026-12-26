/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { RedisConnectionModule } from '../infra/redis/redis.module';
import { SettingsModule } from '../settings/settings.module';
import { User } from '../user/entities/user.entity';
import { OrganizationQuotaTierController } from './controllers/organization-quota-tier.controller';
import { OrganizationSettingsController } from './controllers/organization-settings.controller';
import { OrganizationUsageController } from './controllers/organization-usage.controller';
import { Invitation } from './entities/invitation.entity';
import { Member } from './entities/member.entity';
import { MemberAccess } from './entities/member-access.entity';
import { Organization } from './entities/organization.entity';
import { OrganizationLimits } from './entities/organization-limits.entity';
import { OrganizationQuota } from './entities/organization-quota.entity';
import { OrganizationQuotaIncreaseRequest } from './entities/organization-quota-increase-request.entity';
import { OrganizationRole } from './entities/organization-role.entity';
import { OrganizationSuspension } from './entities/organization-suspension.entity';
import { SuspensionStoppedService } from './entities/suspension-stopped-service.entity';
import { MemberAccessService } from './services/member-access.service';
import { OrganizationService } from './services/organization.service';
import { OrganizationDefaultsService } from './services/organization-defaults.service';
import { OrganizationLimitsService } from './services/organization-limits.service';
import { OrganizationOwnershipService } from './services/organization-ownership.service';
import { OrganizationQuotaService } from './services/organization-quota.service';
import { OrganizationQuotaIncreaseRequestService } from './services/organization-quota-increase-request.service';
import { OrganizationQuotaTierService } from './services/organization-quota-tier.service';
import { OrganizationSettingsService } from './services/organization-settings.service';
import { OrganizationStorageCapService } from './services/organization-storage-cap.service';
import { OrganizationSuspensionService } from './services/organization-suspension.service';
import { PersonalOrganizationService } from './services/personal-organization.service';
import { OrganizationUsageOverviewService } from './services/usage/organization-usage-overview.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([
			Invitation,
			Member,
			MemberAccess,
			Organization,
			OrganizationLimits,
			OrganizationQuota,
			OrganizationQuotaIncreaseRequest,
			OrganizationRole,
			OrganizationSuspension,
			SuspensionStoppedService,
			User,
		]),
		AuditModule,
		RedisConnectionModule,
		SettingsModule,
	],
	controllers: [
		OrganizationQuotaTierController,
		OrganizationSettingsController,
		OrganizationUsageController,
	],
	providers: [
		MemberAccessService,
		OrganizationDefaultsService,
		OrganizationLimitsService,
		OrganizationOwnershipService,
		OrganizationQuotaService,
		OrganizationQuotaIncreaseRequestService,
		OrganizationQuotaTierService,
		OrganizationService,
		OrganizationSettingsService,
		OrganizationStorageCapService,
		OrganizationSuspensionService,
		OrganizationUsageOverviewService,
		PersonalOrganizationService,
	],
	exports: [
		MemberAccessService,
		OrganizationDefaultsService,
		OrganizationLimitsService,
		OrganizationOwnershipService,
		OrganizationQuotaService,
		OrganizationQuotaIncreaseRequestService,
		OrganizationQuotaTierService,
		OrganizationService,
		OrganizationStorageCapService,
		OrganizationSuspensionService,
		OrganizationUsageOverviewService,
		PersonalOrganizationService,
	],
})
export class OrganizationModule {}
