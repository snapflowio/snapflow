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
import { CloudflareModule } from '../cloudflare/cloudflare.module';
import { RedisConnectionModule } from '../infra/redis/redis.module';
import { NetworkingModule } from '../networking/networking.module';
import { OrganizationModule } from '../organization/organization.module';
import { SandboxModule } from '../sandbox/sandbox.module';
import { ServiceModule } from '../service/service.module';
import { WorkloadModule } from '../workload/workload.module';
import { CloudflareWebhookController } from './controllers/cloudflare-webhook.controller';
import { DomainController } from './controllers/domain.controller';
import { SandboxDomainController } from './controllers/sandbox-domain.controller';
import { Domain } from './entities/domain.entity';
import { DomainServiceListener } from './managers/domain-service.listener';
import { CloudflareWebhookService } from './services/cloudflare-webhook.service';
import { DomainService } from './services/domain.service';
import { DomainDuplicationService } from './services/domain-duplication.service';
import { DomainHostService } from './services/domain-host.service';
import { DomainLimitService } from './services/domain-limit.service';
import { DomainOwnerService } from './services/domain-owner.service';
import { DomainOwnershipService } from './services/domain-ownership.service';
import { DomainRoutingService } from './services/domain-routing.service';
import { DomainRoutingSweepService } from './services/domain-routing-sweep.service';
import { DomainVerificationService } from './services/domain-verification.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([Domain]),
		CloudflareModule,
		NetworkingModule,
		OrganizationModule,
		RedisConnectionModule,
		SandboxModule,
		ServiceModule,
		WorkloadModule,
	],
	controllers: [
		CloudflareWebhookController,
		DomainController,
		SandboxDomainController,
	],
	providers: [
		CloudflareWebhookService,
		DomainDuplicationService,
		DomainHostService,
		DomainLimitService,
		DomainOwnerService,
		DomainOwnershipService,
		DomainRoutingService,
		DomainRoutingSweepService,
		DomainService,
		DomainServiceListener,
		DomainVerificationService,
	],
	exports: [
		DomainHostService,
		DomainRoutingSweepService,
		DomainService,
		DomainVerificationService,
	],
})
export class DomainModule {}
