/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Module } from '@nestjs/common';
import { WorkloadModule } from '../workload/workload.module';
import { AdminEgressTierController } from './controllers/admin-egress-tier.controller';
import { OrganizationEgressTierController } from './controllers/organization-egress-tier.controller';
import { EgressPolicyModule } from './egress-policy.module';
import { EgressTierService } from './services/egress-tier.service';

@Module({
	imports: [EgressPolicyModule, WorkloadModule],
	controllers: [OrganizationEgressTierController, AdminEgressTierController],
	providers: [EgressTierService],
	exports: [EgressTierService],
})
export class EgressModule {}
