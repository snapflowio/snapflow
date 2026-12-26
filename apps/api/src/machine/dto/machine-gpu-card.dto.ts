/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { gpuTypeSchema } from '@snapflow/schemas/gpu/schemas/gpu-type.schema';
import * as z from 'zod';
import { int32 } from '../../common/dto/fields/number.field';
import { REPORTED_GPU_CARD_LIMITS } from '../constants/machine-gpu.constants';
import { RENT_GPU_ONLY_WHEN_IDLE_DESCRIPTION } from '../constants/machine-host-settings.constants';
import type { Machine } from '../entities/machine.entity';
import { gpuCardActionSchema } from '../enums/gpu-card-action.enum';
import { gpuCardStateSchema } from '../enums/gpu-card-state.enum';
import { gpuConnectionSchema } from '../enums/gpu-connection.enum';
import { gpuOfferProblemSchema } from '../enums/gpu-offer-problem.enum';
import {
	cardGpuType,
	gpuOfferProblem,
	isCardStopped,
} from '../utils/machine-gpu.util';

const reportedGpuCardFields = z.strictObject({
	id: z.string().min(1).max(REPORTED_GPU_CARD_LIMITS.ID_LENGTH).meta({
		description: 'Identifies the card on its machine across restarts',
		example: '0000:01:00.0',
	}),
	pciDeviceId: z
		.string()
		.regex(/^0x[0-9a-f]{4}$/)
		.meta({ description: 'PCI device ID of the card', example: '0x2f04' }),
	name: z.string().max(REPORTED_GPU_CARD_LIMITS.NAME_LENGTH).meta({
		description: 'Name the driver or the machine gives the card',
		example: 'NVIDIA GeForce RTX 5070',
	}),
	memoryMiB: int32.nonnegative().meta({
		description: 'Memory of the card in MiB; 0 when the machine cannot read it',
		example: 12_227,
	}),
	connection: gpuConnectionSchema,
	drawsScreen: z.boolean().meta({
		description:
			"Whether the card draws the host's screen while it is rented; such a card takes only interruptible work",
	}),
	state: gpuCardStateSchema,
	workloadId: z.uuid().optional().meta({
		description:
			'Workload that holds the card; absent on a rented card while a machine test holds it',
	}),
	interruptible: z.boolean().optional().meta({
		description:
			'Whether the work that holds the card is interruptible, so the host can stop it now; absent while no workload holds the card',
	}),
	reason: z
		.string()
		.max(REPORTED_GPU_CARD_LIMITS.REASON_LENGTH)
		.optional()
		.meta({
			description: 'Host-safe reason a card is quarantined or unavailable',
		}),
});

export const reportedGpuCardSchema = contract(
	'ReportedGpuCard',
	reportedGpuCardFields
);

export type ReportedGpuCardDto = z.output<typeof reportedGpuCardSchema>;

export const machineGpuCardSchema = contract(
	'MachineGpuCard',
	reportedGpuCardFields.extend({
		gpuType: gpuTypeSchema.nullable().meta({
			description: 'Model in the GPU catalog; null when it is not supported',
		}),
		stopped: z.boolean().meta({
			description:
				'Whether the host stopped renting the card; it takes no new work, and work that is still running may finish',
		}),
	})
);

export type MachineGpuCardDto = z.input<typeof machineGpuCardSchema>;

export const controlGpuCardSchema = contract(
	'ControlGpuCard',
	z.strictObject({
		cardId: reportedGpuCardFields.shape.id,
		action: gpuCardActionSchema,
	})
);

export type ControlGpuCardDto = z.output<typeof controlGpuCardSchema>;

export const hostPresentSchema = z.boolean().meta({
	description:
		'Whether someone used the computer in the last minutes. Reported only while the machine rents a GPU that draws the screen only when idle; false otherwise',
});

export const machineGpuSchema = contract(
	'MachineGpu',
	z.strictObject({
		rentGpu: z.boolean().meta({
			description: 'Whether the machine rents its GPUs',
		}),
		rentGpuOnlyWhenIdle: z.boolean().meta({
			description: RENT_GPU_ONLY_WHEN_IDLE_DESCRIPTION,
		}),
		hostPresent: hostPresentSchema,
		offerProblem: gpuOfferProblemSchema.nullable().meta({
			description:
				'Why the machine is offered without its GPUs; null when nothing is wrong or it has none',
		}),
		cards: z.array(machineGpuCardSchema),
	})
);

export type MachineGpuDto = z.input<typeof machineGpuSchema>;

export const rentMachineGpuSchema = contract(
	'RentMachineGpu',
	z.strictObject({
		rentGpu: z.boolean().meta({
			description:
				'Rent the GPUs of the machine; turning it off lets running work finish',
		}),
		rentGpuOnlyWhenIdle: z.boolean().meta({
			description: RENT_GPU_ONLY_WHEN_IDLE_DESCRIPTION,
		}),
	})
);

export type RentMachineGpuDto = z.output<typeof rentMachineGpuSchema>;

export function toMachineGpuDto(
	machine: Pick<
		Machine,
		'gpuCards' | 'stoppedGpuCards' | 'hostSettings' | 'hostPresent'
	>
): MachineGpuDto {
	return {
		rentGpu: machine.hostSettings.rentGpu,
		rentGpuOnlyWhenIdle: machine.hostSettings.rentGpuOnlyWhenIdle,
		hostPresent: machine.hostPresent,
		offerProblem: gpuOfferProblem(machine.gpuCards),
		cards: toMachineGpuCardDtos(machine),
	};
}

export function toMachineGpuCardDtos(
	machine: Pick<Machine, 'gpuCards' | 'stoppedGpuCards'>
): MachineGpuCardDto[] {
	return machine.gpuCards.map((card) => ({
		...card,
		gpuType: cardGpuType(card),
		stopped: isCardStopped(machine, card),
	}));
}
