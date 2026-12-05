/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { MachineTunnelPlanBridgeDto } from '../../networking/dto/machine-tunnel-plan.bridge';
import type { MachineTunnelPlanDto } from '../../networking/dto/machine-tunnel-plan.dto';
import { MachineSettlementDocumentBridgeDto } from '../../settlement/dto/machine-settlement.bridge';
import type { MachineSettlementDocumentDto } from '../../settlement/dto/machine-settlement.dto';
import { MachineHostSettingsDocumentDto } from './machine-host-settings.dto';
import { MachineSandboxDesiredStateDto } from './machine-sandbox-control.dto';

const UNCHANGED_SECTION =
	'; omitted when unchanged since the revision sent in If-None-Match';

@ApiSchema({ name: 'MachineDesiredState' })
export class MachineDesiredStateDto {
	@ApiProperty({
		description:
			'Revision of the whole desired state, also sent as the ETag; send it back in If-None-Match to wait for the next change',
	})
	revision: string;

	@ApiPropertyOptional({
		type: MachineSandboxDesiredStateDto,
		description: `The sandboxes and snapshots the machine runs${UNCHANGED_SECTION}`,
	})
	sandboxes?: MachineSandboxDesiredStateDto;

	@ApiPropertyOptional({
		type: MachineSettlementDocumentBridgeDto,
		description: `The payment channels paying the machine's host key, their latest vouchers and the relayer's fee quote${UNCHANGED_SECTION}`,
	})
	settlement?: MachineSettlementDocumentDto;

	@ApiPropertyOptional({
		type: MachineTunnelPlanBridgeDto,
		description: `The immutable machine tunnel plan${UNCHANGED_SECTION}`,
	})
	tunnelPlan?: MachineTunnelPlanDto;

	@ApiPropertyOptional({
		type: MachineHostSettingsDocumentDto,
		description: `The settings the host set for the machine in the dashboard${UNCHANGED_SECTION}`,
	})
	hostSettings?: MachineHostSettingsDocumentDto;
}
