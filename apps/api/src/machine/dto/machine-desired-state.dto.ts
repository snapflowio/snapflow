/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { machineTunnelPlanSchema } from '../../networking/dto/machine-tunnel-plan.dto';
import { machineSettlementDocumentSchema } from '../../settlement/dto/machine-settlement.dto';
import { machineWorkloadDesiredStateSchema } from './contract/workload-desired-state.dto';
import { machineHostSettingsDocumentSchema } from './machine-host-settings.dto';
import { machineRevocationSchema } from './machine-revocation.dto';

const UNCHANGED_SECTION =
	'; omitted when unchanged since the revision sent in If-None-Match';

export const machineDesiredStateSchema = contract(
	'MachineDesiredState',
	z.object({
		revision: z.string().meta({
			description:
				'Revision of the whole desired state, also sent as the ETag; send it back in If-None-Match to wait for the next change',
		}),
		revocation: machineRevocationSchema.nullable().meta({
			description:
				'Set while Snapflow revokes the machine; null when there is no revocation or it was withdrawn. The machine moves its workloads off, confirms the revocation, and only then erases its workloads, volumes and keys',
		}),
		workloads: machineWorkloadDesiredStateSchema.optional().meta({
			description: `The workloads the machine runs and the images they need${UNCHANGED_SECTION}`,
		}),
		settlement: machineSettlementDocumentSchema.optional().meta({
			description: `The machine's payout pin, its orders and their funding, and the host key's earnings${UNCHANGED_SECTION}`,
		}),
		tunnelPlan: machineTunnelPlanSchema.optional().meta({
			description: `The immutable machine tunnel plan${UNCHANGED_SECTION}`,
		}),
		hostSettings: machineHostSettingsDocumentSchema.optional().meta({
			description: `The settings the host set for the machine in the dashboard and the runtime policy of the platform${UNCHANGED_SECTION}`,
		}),
	})
);

export type MachineDesiredStateDto = z.input<typeof machineDesiredStateSchema>;
