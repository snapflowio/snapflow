/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Module } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module';
import { LocationModule } from '../location/location.module';
import { MachineModule } from '../machine/machine.module';
import { MarketplaceModule } from '../marketplace/marketplace.module';
import { SettingsModule } from '../settings/settings.module';
import { SettlementModule } from '../settlement/settlement.module';
import { MachineAvailabilityService } from './services/machine-availability.service';
import { MachineCapacityService } from './services/machine-capacity.service';
import { MachineSchedulingService } from './services/machine-scheduling.service';
import { PlacementQuoteService } from './services/placement-quote.service';
import { WorkloadPlacementService } from './services/workload-placement.service';
import { WorkloadPlacementControlService } from './services/workload-placement-control.service';
import { WorkloadPlacementResolverService } from './services/workload-placement-resolver.service';

@Module({
	imports: [
		BillingModule,
		MarketplaceModule,
		LocationModule,
		MachineModule,
		SettingsModule,
		SettlementModule,
	],
	providers: [
		MachineAvailabilityService,
		PlacementQuoteService,
		MachineCapacityService,
		MachineSchedulingService,
		WorkloadPlacementControlService,
		WorkloadPlacementResolverService,
		WorkloadPlacementService,
	],
	exports: [
		MachineAvailabilityService,
		PlacementQuoteService,
		MachineCapacityService,
		MachineSchedulingService,
		WorkloadPlacementControlService,
		WorkloadPlacementResolverService,
		WorkloadPlacementService,
	],
})
export class PlacementModule {}
