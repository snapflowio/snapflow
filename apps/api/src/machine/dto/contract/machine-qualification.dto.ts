/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { offsetDateTime } from '@snapflow/schemas/common/fields/date-time.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import {
	nonnegativeInteger,
	positiveInteger,
} from '../../../common/dto/fields/number.field';
import {
	sha256Digest,
	sha256Hex,
} from '../../../usage/schemas/machine-usage-envelope.schema';
import {
	MACHINE_QUALIFICATION_CHECK,
	MACHINE_QUALIFICATION_LIMITS,
} from '../../constants/machine-qualification.constants';
import { uint64 } from '../fields/machine-contract.field';

const audience = z
	.string()
	.nonempty()
	.max(MACHINE_QUALIFICATION_LIMITS.AUDIENCE_LENGTH);

const machineKeyId = z
	.string()
	.nonempty()
	.max(MACHINE_QUALIFICATION_LIMITS.MACHINE_KEY_ID_LENGTH);

const nonce = z
	.string()
	.min(MACHINE_QUALIFICATION_LIMITS.NONCE_MIN_LENGTH)
	.max(MACHINE_QUALIFICATION_LIMITS.NONCE_MAX_LENGTH);

export const machineQualificationCheckSchema = contract(
	'MachineQualificationCheck',
	z.enum(MACHINE_QUALIFICATION_CHECK)
);

export const machineQualificationWorkLimitsSchema = contract(
	'MachineQualificationWorkLimits',
	z.object({
		maximumDurationSeconds: positiveInteger,
		diskSampleBytes: uint64,
		cpuIterations: positiveInteger,
	})
);

export const machineQualificationCanarySchema = contract(
	'MachineQualificationCanary',
	z.object({
		snapshot: z.string().nonempty(),
		cpu: positiveInteger,
		memoryGiB: positiveInteger,
		storageGiB: positiveInteger,
	})
);

export const machineQualificationRequestSchema = contract(
	'MachineQualificationRequest',
	z.object({
		audience,
		challengeId: z.uuid(),
		machineId: z.uuid(),
		sessionId: z.uuid(),
		sessionGeneration: positiveInteger,
		machineKeyId,
		nonce,
		inputFingerprint: sha256Digest,
		issuedAt: offsetDateTime,
		expiresAt: offsetDateTime,
		requestedCheckIds: z.array(machineQualificationCheckSchema),
		workLimits: machineQualificationWorkLimitsSchema,
		canary: machineQualificationCanarySchema,
	})
);

export type MachineQualificationRequest = z.input<
	typeof machineQualificationRequestSchema
>;

export const machineQualificationCheckResultSchema = contract(
	'MachineQualificationCheckResult',
	z.strictObject({
		checkId: z
			.string()
			.nonempty()
			.max(MACHINE_QUALIFICATION_LIMITS.CHECK_ID_LENGTH),
		passed: z.boolean(),
		durationMs: nonnegativeInteger,
		reasonCode: z
			.string()
			.nonempty()
			.max(MACHINE_QUALIFICATION_LIMITS.REASON_CODE_LENGTH),
	})
);

export const machineQualificationEvidencePayloadSchema = contract(
	'MachineQualificationEvidencePayload',
	z.strictObject({
		audience,
		challengeId: z.uuid(),
		requestDigest: sha256Hex,
		machineId: z.uuid(),
		sessionId: z.uuid(),
		sessionGeneration: positiveInteger,
		machineKeyId,
		nonce,
		inputFingerprint: sha256Digest,
		issuedAt: offsetDateTime,
		completedAt: offsetDateTime,
		releaseDigest: sha256Digest,
		hypervisorVersion: z
			.string()
			.nonempty()
			.max(MACHINE_QUALIFICATION_LIMITS.HYPERVISOR_VERSION_LENGTH)
			.optional()
			.meta({
				description:
					'Hypervisor version the checks ran on, the same value the machine reports in its capabilities',
			}),
		environmentFingerprint: sha256Digest,
		checkResults: z
			.array(machineQualificationCheckResultSchema)
			.min(1)
			.max(MACHINE_QUALIFICATION_LIMITS.MAX_CHECKS),
		metrics: z.record(
			z.string().max(MACHINE_QUALIFICATION_LIMITS.METRIC_NAME_LENGTH),
			nonnegativeInteger
		),
	})
);

export type MachineQualificationEvidencePayload = z.output<
	typeof machineQualificationEvidencePayloadSchema
>;

export const machineQualificationEvidenceEnvelopeSchema = contract(
	'MachineQualificationEvidenceEnvelope',
	z.strictObject({
		payload: machineQualificationEvidencePayloadSchema,
		signature: z
			.string()
			.nonempty()
			.max(MACHINE_QUALIFICATION_LIMITS.SIGNATURE_LENGTH),
	})
);

export type MachineQualificationEvidenceEnvelope = z.output<
	typeof machineQualificationEvidenceEnvelopeSchema
>;
