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

const machineIdentityFields = { machineId: z.uuid() };

export const createMachineSessionSchema = contract(
	'CreateMachineSessionDto',
	z.strictObject(machineIdentityFields)
);

export type CreateMachineSessionDto = z.output<
	typeof createMachineSessionSchema
>;

export const machineIdentityQuerySchema = z.strictObject(machineIdentityFields);

export type MachineIdentityQueryDto = z.output<
	typeof machineIdentityQuerySchema
>;

export const machineSessionSchema = contract(
	'MachineSessionDto',
	z.object({
		sessionId: z.uuid(),
		tokenType: z.literal(MACHINE_AUTHORIZATION_SCHEME),
		token: z.string().meta({
			description:
				'Short-lived opaque token sender-constrained to the enrolled machine key',
		}),
		expiresAt: z.iso.datetime(),
		generation: int32,
	})
);

export type MachineSessionDto = z.input<typeof machineSessionSchema>;

export const renewMachineSessionSchema = contract(
	'RenewMachineSessionDto',
	z.object({ expiresAt: z.iso.datetime() })
);

export type RenewMachineSessionDto = z.input<typeof renewMachineSessionSchema>;
