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
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { nonnegativeInteger } from '../../common/dto/fields/number.field';
import {
	type MachineMarketplaceStatusDto,
	machineMarketplaceStatusSchema,
} from '../../marketplace/dto/machine-marketplace-status.dto';
import type { Machine } from '../entities/machine.entity';
import { machineEnrollmentPhaseSchema } from '../enums/machine-enrollment-phase.enum';
import { machineEnrollmentPhase } from '../utils/enrollment/machine-enrollment-phase.util';
import { machineFields, toMachineDto } from './machine.dto';
import {
	type MachineRevocationStatusDto,
	machineRevocationStatusSchema,
} from './machine-revocation.dto';

export const machineFullFields = machineFields.extend({
	marketplace: machineMarketplaceStatusSchema.nullable().meta({
		description:
			'Marketplace tier and listing state of the machine; null before the machine exists',
	}),
	enrollmentPhase: machineEnrollmentPhaseSchema.meta({
		description:
			'Where the machine is on its way to the marketplace: connecting, connected, benchmarking, awaiting_approval, ready_to_list and listed in order; benchmark_deferred while a deferred benchmark waits for its automatic retry; or a failure such as benchmark_failed or benchmark_expired',
	}),
	retiringVolumes: nonnegativeInteger.meta({
		description:
			'Volumes stored on this withdrawn machine that still wait for their final backup; decommissioning waits for them while the machine stays online',
	}),
	revocation: machineRevocationStatusSchema.nullable().meta({
		description:
			'Set while Snapflow revokes the machine: the evacuation and, once ordered, the erase the machine has not reported yet. Null when no revocation is open',
	}),
});

export const machineFullSchema = contract('MachineFull', machineFullFields);

export type MachineFullDto = z.input<typeof machineFullSchema>;

export function toMachineFullDto(
	machine: Machine,
	marketplace: MachineMarketplaceStatusDto | null,
	retiringVolumes: number,
	revocation: MachineRevocationStatusDto | null
): MachineFullDto {
	return {
		...toMachineDto(machine),
		marketplace,
		enrollmentPhase: machineEnrollmentPhase(machine, marketplace),
		retiringVolumes,
		revocation,
	};
}

export const machineFullPageSchema = cursorPage(
	'MachineFullPage',
	machineFullSchema
);

export type MachineFullPageDto = z.input<typeof machineFullPageSchema>;
