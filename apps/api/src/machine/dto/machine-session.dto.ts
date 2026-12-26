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
import { int32 } from '../../common/dto/fields/number.field';
import { MACHINE_AUTHORIZATION_SCHEME } from '../constants/machine-session.constants';
import { machineRevocationSchema } from './machine-revocation.dto';
import { machineRuntimePolicySchema } from './machine-runtime-policy.dto';

export const createMachineSessionSchema = contract(
	'CreateMachineSession',
	z.strictObject({ machineId: z.uuid() })
);

export type CreateMachineSessionDto = z.output<
	typeof createMachineSessionSchema
>;

export const machineSessionSchema = contract(
	'MachineSession',
	z.object({
		sessionId: z.uuid(),
		tokenType: z.literal(MACHINE_AUTHORIZATION_SCHEME),
		token: z.string().meta({
			description:
				'Short-lived opaque token sender-constrained to the enrolled machine key',
		}),
		expiresAt: z.iso.datetime(),
		generation: int32,
		runtimePolicy: machineRuntimePolicySchema.meta({
			description:
				'What the machine runs its workloads with for the length of this session',
		}),
		revocation: machineRevocationSchema.nullable().meta({
			description:
				'The standing of the machine when the session opened. The machine reads it before it starts any workload from local state: with a final revocation it starts nothing, erases its workloads, volumes and keys and reports it; such a session reaches only the revocation and session routes',
		}),
	})
);

export type MachineSessionDto = z.input<typeof machineSessionSchema>;

export const renewMachineSessionSchema = contract(
	'RenewMachineSession',
	z.object({ expiresAt: z.iso.datetime() })
);

export type RenewMachineSessionDto = z.input<typeof renewMachineSessionSchema>;
