/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Module } from '@nestjs/common';
import { ControlWakeModule } from '../infra/control-wake/control-wake.module';
import { NetworkingModule } from '../networking/networking.module';
import { SettlementMachineModule } from '../settlement/settlement-machine.module';
import { MachineDesiredStateController } from './controllers/machine-desired-state.controller';
import { MachineRevocationController } from './controllers/machine-revocation.controller';
import { MachineModule } from './machine.module';
import { MachineDesiredStateLongPollService } from './services/desired-state/machine-desired-state-long-poll.service';

@Module({
	imports: [
		ControlWakeModule,
		MachineModule,
		NetworkingModule,
		SettlementMachineModule,
	],
	controllers: [MachineDesiredStateController, MachineRevocationController],
	providers: [MachineDesiredStateLongPollService],
})
export class MachineControlModule {}
