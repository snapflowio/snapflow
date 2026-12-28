/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { PlacementPrice } from '../../../marketplace/entities/placement-price.entity';
import type { UsageQuantities } from '../../../marketplace/types/pricing.types';
import type { WorkloadBillableUsage } from '../../../usage/entities/workload-billable-usage.entity';
import type {
	VerifiedMachineUsageReading,
	VerifiedMachineUsageReceipt,
} from '../../../usage/utils/evidence/machine-usage-evidence.util';
import { quantityColumns } from '../../../usage/utils/usage-quantities.util';
import type { BillingLineItem } from '../../entities/billing-line-item.entity';
import {
	type ComputeEvidenceBundle,
	type ComputeEvidenceReceipt,
} from '../../schemas/billing-evidence-bundle.schema';
import type { AttestedCharge } from './billing-attestation.util';
import type { UsageAttestation } from './usage-attestation.util';

export interface StoredVerifiedReceipt {
	id: string;
	verified: VerifiedMachineUsageReceipt;
}

export function computeEvidenceBundle(
	billable: WorkloadBillableUsage,
	line: Pick<BillingLineItem, 'id' | 'contentDigest'>,
	receipts: readonly StoredVerifiedReceipt[],
	attestation: UsageAttestation,
	reconciledAt: Date,
	placementPrice: Pick<PlacementPrice, 'priceCardId'>
): ComputeEvidenceBundle {
	return {
		kind: 'compute',
		lineItemId: line.id,
		lineContentDigest: line.contentDigest,
		createdAt: reconciledAt.toISOString(),
		source: {
			usagePeriodId: billable.usagePeriodId,
			machineId: billable.machineId,
			placementId: billable.placementId,
			workloadId: billable.workloadId,
			assignmentGeneration: billable.assignmentGeneration,
			startAt: billable.startAt.toISOString(),
			endAt: billable.endAt.toISOString(),
			durationMillis: billable.durationMillis,
			cpu: billable.cpu,
			memoryGiB: billable.memoryGiB,
			diskGiB: billable.diskGiB,
			gpu: billable.gpu,
			placementPriceId: billable.placementPriceId,
			priceCardId: placementPrice.priceCardId,
			quantities: {
				vcpuMillis: billable.vcpuMillis,
				memoryGibMillis: billable.memoryGibMillis,
				gpuMillis: billable.gpuMillis,
				runningDiskGibMillis: billable.runningDiskGibMillis,
				stoppedDiskGibMillis: billable.stoppedDiskGibMillis,
				runningMillis: billable.runningMillis,
			},
			priceMicroUsd: billable.priceMicroUsd,
			supplyCostMicroUsd: billable.supplyCostMicroUsd,
		},
		attestation: attestationEvidence(attestation, reconciledAt),
		receipts: receipts.map(receiptEvidence),
	};
}

export function attestationEvidence(
	attestation: UsageAttestation,
	reconciledAt: Date
): ComputeEvidenceBundle['attestation'] {
	return {
		computeMillis: attestation.computeMillis.toString(),
		storageMillis: attestation.storageMillis.toString(),
		receiptCount: attestation.receiptCount,
		...chargeEvidence(attestation, reconciledAt),
	};
}

export function chargeEvidence(
	{
		attestedQuantities,
		charged,
		creditMicroUsd,
	}: AttestedCharge & { attestedQuantities: UsageQuantities },
	reconciledAt: Date
) {
	return {
		attestedQuantities: quantityColumns(attestedQuantities),
		chargedMicroUsd: charged.priceMicroUsd.toString(),
		chargedSupplyCostMicroUsd: charged.supplyCostMicroUsd.toString(),
		creditedMicroUsd: creditMicroUsd.toString(),
		reconciledAt: reconciledAt.toISOString(),
	};
}

export function receiptEvidence({
	id,
	verified,
}: StoredVerifiedReceipt): ComputeEvidenceReceipt {
	return {
		id,
		...signedReading(verified),
		intervalStartAt: verified.intervalStartAt.toISOString(),
		intervalStartState: verified.intervalStartState,
		acceptedComputeDeltaMillis: verified.computeMillis.toString(),
		acceptedStorageDeltaMillis: verified.storageMillis.toString(),
		predecessor: verified.predecessor && signedReading(verified.predecessor),
	};
}

function signedReading(reading: VerifiedMachineUsageReading) {
	return {
		signerPublicKey: reading.signerPublicKey,
		payloadDigest: reading.payloadDigest,
		envelope: reading.envelope,
	};
}
