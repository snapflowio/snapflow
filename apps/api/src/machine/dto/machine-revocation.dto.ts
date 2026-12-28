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
import { nonnegativeInteger } from '../../common/dto/fields/number.field';
import type { MachineRevocation } from '../entities/machine-revocation.entity';
import { machineRevocationReasonSchema } from '../enums/machine-revocation-reason.enum';
import { machineRevocationStateSchema } from '../enums/machine-revocation-state.enum';

export const machineRevocationSchema = contract(
	'MachineRevocation',
	z.object({
		reason: machineRevocationReasonSchema,
		final: z.boolean().meta({
			description:
				'False while the machine is only evacuated; true once Snapflow ordered the erase: the machine starts no workload, confirms the order immediately before erasing, erases its workloads, volumes and keys and reports it. Snapflow withdraws the order if no sanctions case of the organization stays confirmed',
		}),
	})
);

export type MachineRevocationDto = z.infer<typeof machineRevocationSchema>;

export const machineRevocationStatusSchema = contract(
	'MachineRevocationStatus',
	z.object({
		state: machineRevocationStateSchema,
		reason: machineRevocationReasonSchema,
		startedAt: z.iso.datetime(),
		progressAt: z.iso.datetime().meta({
			description:
				'When Snapflow last saw the evacuation make progress: a workload moved off or a volume got its final backup. The time also moves while the machine is not connected, because the stall clock only runs for a connected machine',
		}),
		remainingWorkloads: nonnegativeInteger.meta({
			description:
				'Customer workloads still on the machine when Snapflow last looked',
		}),
		remainingVolumes: nonnegativeInteger.meta({
			description:
				'Customer volumes on the machine that still had no final backup when Snapflow last looked',
		}),
		escalatedAt: z.iso.datetime().nullable().meta({
			description:
				'When Snapflow stopped every workload left on the machine so its volumes get a final backup, because the evacuation stalled or its hard cap came close; null if that was not needed',
		}),
		eraseOrderedAt: z.iso.datetime().nullable().meta({
			description:
				'When Snapflow ordered the machine to erase its disks; the order stands while a sanctions case of the organization stays confirmed and until the machine reports it erased, also while the machine is offline or retired',
		}),
	})
);

export type MachineRevocationStatusDto = z.input<
	typeof machineRevocationStatusSchema
>;

export function toMachineRevocationStatusDto(
	revocation: MachineRevocation
): MachineRevocationStatusDto {
	return {
		state: revocation.state,
		reason: revocation.reason,
		startedAt: revocation.startedAt.toISOString(),
		progressAt: revocation.progressAt.toISOString(),
		remainingWorkloads: revocation.remainingWorkloads,
		remainingVolumes: revocation.remainingVolumes,
		escalatedAt: revocation.escalatedAt?.toISOString() ?? null,
		eraseOrderedAt: revocation.eraseOrderedAt?.toISOString() ?? null,
	};
}
