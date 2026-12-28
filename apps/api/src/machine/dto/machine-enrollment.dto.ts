/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { offsetDateTime } from '@snapflow/schemas/common/fields/date-time.field';
import {
	hexString,
	safeDisplayString,
} from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { evmAddress } from '../../settlement/dto/fields/evm.field';
import { MACHINE_ENROLLMENT_TOKEN_MAX_LENGTH } from '../constants/machine-enrollment.constants';
import {
	MACHINE_NAME_MAX_LENGTH,
	MACHINE_NAME_MIN_LENGTH,
	MACHINE_NAME_REGEX,
} from '../constants/machine-name-regex.constants';
import {
	MACHINE_HOST_SIGNATURE_PATTERN,
	MACHINE_IDENTITY_PUBLIC_KEY_MAX_LENGTH,
	MACHINE_REGISTRATION_APP_VERSION_MAX_LENGTH,
} from '../constants/machine-registration.constants';
import { hostInventorySchema } from './contract/benchmark-result.dto';

const machineEnrollmentProofFields = z.strictObject({
	name: safeDisplayString
		.trim()
		.min(MACHINE_NAME_MIN_LENGTH)
		.max(MACHINE_NAME_MAX_LENGTH)
		.regex(MACHINE_NAME_REGEX, {
			error:
				'The machine name may contain only letters, numbers, underscores, periods and hyphens',
		})
		.meta({ example: 'garage-4090' }),
	identityPublicKey: z
		.string()
		.max(MACHINE_IDENTITY_PUBLIC_KEY_MAX_LENGTH)
		.meta({ description: 'PEM-encoded Ed25519 public identity key' }),
	hostAddress: evmAddress.meta({
		description:
			"Address of the machine's secp256k1 host key, the on-chain host of its payment channels",
	}),
	issuedAt: offsetDateTime.meta({
		description: 'Time the proof was signed, within five minutes of now',
	}),
	nonce: z
		.string()
		.meta({ description: 'Unpadded base64url nonce of at least 16 bytes' }),
	identitySignature: z.string().meta({
		description:
			'Unpadded base64url Ed25519 signature of the proof message by the identity key',
	}),
	hostSignature: hexString(MACHINE_HOST_SIGNATURE_PATTERN).meta({
		description:
			'0x-prefixed 65-byte EIP-191 personal_sign signature of the proof message by the host key',
	}),
	appVersion: z
		.string()
		.max(MACHINE_REGISTRATION_APP_VERSION_MAX_LENGTH)
		.optional(),
});

export const machineEnrollmentProofSchema = contract(
	'MachineEnrollmentProof',
	machineEnrollmentProofFields
);

export type MachineEnrollmentProofDto = z.output<
	typeof machineEnrollmentProofSchema
>;

export const enrollMachineSchema = contract(
	'EnrollMachine',
	machineEnrollmentProofFields.extend({
		token: z.string().max(MACHINE_ENROLLMENT_TOKEN_MAX_LENGTH).meta({
			description:
				'The enrollment key from the dashboard; a single-use key is spent by the first enrollment',
		}),
		inventory: hostInventorySchema.meta({
			description:
				'Digests of the hardware identifiers; hardware banned from Snapflow cannot enroll',
		}),
	})
);

export type EnrollMachineDto = z.output<typeof enrollMachineSchema>;

export const machineEnrollmentSchema = contract(
	'MachineEnrollment',
	z.object({
		machineId: z.uuid(),
		organizationId: z
			.uuid()
			.meta({ description: 'Organization owning the machine' }),
		hostAddress: evmAddress.meta({
			description: 'The registered host key address',
		}),
	})
);

export type MachineEnrollmentDto = z.input<typeof machineEnrollmentSchema>;
