/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { z } from 'zod';
import { MachineUsageRuntimeState } from '../../machine/enums/machine-usage-runtime-state.enum';
import {
	machineUsageEnvelopeSchema,
	sha256Hex as sha256,
	isoTimestamp as timestamp,
	unsignedIntegerString as unsignedInteger,
} from '../../usage/schemas/machine-usage-envelope.schema';
import { billingLineQuantitiesSchema } from './billing-line-quantities.schema';

const nonnegativeDecimal = z.string().regex(/^\d+(?:\.\d+)?$/);

const signedMachineUsageReading = z.strictObject({
	signerPublicKey: z.string().min(1),
	payloadDigest: sha256,
	envelope: machineUsageEnvelopeSchema,
});

const machineUsageReceipt = signedMachineUsageReading.extend({
	id: z.uuid(),
	intervalStartAt: timestamp,
	intervalStartState: z.enum(MachineUsageRuntimeState),
	acceptedComputeDeltaMillis: unsignedInteger,
	acceptedStorageDeltaMillis: unsignedInteger,
	predecessor: signedMachineUsageReading.nullable(),
});

const attestationHeader = z.strictObject({
	storageMillis: unsignedInteger,
	attestedQuantities: billingLineQuantitiesSchema,
	chargedMicroUsd: unsignedInteger,
	chargedSupplyCostMicroUsd: unsignedInteger,
	creditedMicroUsd: unsignedInteger,
	reconciledAt: timestamp,
});

const evidenceHeader = {
	lineItemId: z.uuid(),
	lineContentDigest: sha256,
	createdAt: timestamp,
};

const pricedSource = {
	quantities: billingLineQuantitiesSchema,
	priceMicroUsd: unsignedInteger,
	supplyCostMicroUsd: unsignedInteger,
};

const computeEvidence = z.strictObject({
	...evidenceHeader,
	kind: z.literal('compute'),
	source: z.strictObject({
		usagePeriodId: z.uuid(),
		machineId: z.uuid(),
		placementId: z.uuid(),
		workloadId: z.string().min(1),
		assignmentGeneration: z.number().int().positive(),
		startAt: timestamp,
		endAt: timestamp,
		durationMillis: unsignedInteger,
		cpu: nonnegativeDecimal,
		memoryGiB: nonnegativeDecimal,
		diskGiB: nonnegativeDecimal,
		gpu: nonnegativeDecimal,
		placementPriceId: z.uuid(),
		priceCardId: z.uuid(),
		...pricedSource,
	}),
	attestation: attestationHeader.extend({
		computeMillis: unsignedInteger,
		receiptCount: z.number().int().nonnegative(),
	}),
	receipts: z.array(machineUsageReceipt),
});

const machineVolumeReading = z.strictObject({
	sampledAt: timestamp,
	sizeGiB: z.number().int().positive(),
	signerPublicKey: z.string().min(1),
	signature: z.string().min(1),
});

const volumeEvidence = z.strictObject({
	...evidenceHeader,
	kind: z.literal('volume'),
	source: z.strictObject({
		usagePeriodId: z.uuid(),
		machineId: z.uuid(),
		volumeId: z.uuid(),
		sizeGiB: z.number().int().positive(),
		startAt: timestamp,
		endAt: timestamp,
		priceCardId: z.uuid(),
		supplyDiskGibMonthMicroUsd: unsignedInteger,
		priceDiskGibMonthMicroUsd: unsignedInteger,
		...pricedSource,
	}),
	attestation: attestationHeader,
	readings: z.array(machineVolumeReading),
});

export const BillingEvidenceBundlePayloadSchema = z.discriminatedUnion('kind', [
	computeEvidence,
	volumeEvidence,
]);

export type BillingEvidenceBundlePayload = z.infer<
	typeof BillingEvidenceBundlePayloadSchema
>;

export type VolumeEvidenceBundle = z.infer<typeof volumeEvidence>;
export type ComputeEvidenceBundle = z.infer<typeof computeEvidence>;
export type ComputeEvidenceReceipt = z.infer<typeof machineUsageReceipt>;
