/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	PriceTerms,
	UsageQuantities,
} from '../../../marketplace/types/pricing.types';
import type { MachineVolumeReading } from '../../../usage/entities/machine-volume-reading.entity';
import type { VolumeUsagePeriod } from '../../../usage/entities/volume-usage-period.entity';
import { overlapMillis } from '../../../usage/utils/receipt-window-overlap.util';
import { parseQuantityColumns } from '../../../usage/utils/usage-quantities.util';
import type { BillingLineItem } from '../../entities/billing-line-item.entity';
import type { VolumeEvidenceBundle } from '../../schemas/billing-evidence-bundle.schema';
import { volumeQuantities } from '../volume-usage-charge.util';
import {
	type AttestedCharge,
	attestedCharge,
} from './billing-attestation.util';
import { chargeEvidence } from './compute-evidence.util';

export type VolumeSource = VolumeEvidenceBundle['source'];

export interface VolumeAttestation extends AttestedCharge {
	storageMillis: bigint;
	attestedQuantities: UsageQuantities;
}

export function attestVolumeWindow(
	source: Pick<VolumeSource, 'startAt' | 'endAt' | 'sizeGiB' | 'quantities'>,
	terms: PriceTerms,
	readings: readonly Pick<MachineVolumeReading, 'sampledAt' | 'sizeGiB'>[]
): VolumeAttestation {
	const window = {
		startMillis: Date.parse(source.startAt),
		endMillis: Date.parse(source.endAt),
	};
	const storageMillis = readings.reduce((attested, reading, index) => {
		const previous = readings[index - 1];
		if (
			!previous ||
			previous.sizeGiB < source.sizeGiB ||
			reading.sizeGiB < source.sizeGiB
		) {
			return attested;
		}
		const interval = {
			startMillis: previous.sampledAt.getTime(),
			endMillis: reading.sampledAt.getTime(),
		};
		return attested + BigInt(overlapMillis(interval, window));
	}, 0n);
	const attested = volumeQuantities(source.sizeGiB, storageMillis);
	return {
		storageMillis,
		attestedQuantities: attested,
		...attestedCharge(terms, parseQuantityColumns(source.quantities), attested),
	};
}

export function volumeSource(
	period: VolumeUsagePeriod,
	line: BillingLineItem
): VolumeSource {
	if (!line.quantities) {
		throw new Error(`Volume billing line ${line.id} has no quantities`);
	}
	return {
		usagePeriodId: period.id,
		machineId: period.machineId,
		volumeId: period.volumeId,
		sizeGiB: period.sizeGiB,
		startAt: line.periodStart.toISOString(),
		endAt: line.periodEnd.toISOString(),
		priceCardId: period.priceCardId,
		supplyDiskGibMonthMicroUsd: period.supplyDiskGibMonthMicroUsd,
		priceDiskGibMonthMicroUsd: period.priceDiskGibMonthMicroUsd,
		quantities: line.quantities,
		priceMicroUsd: line.amountMicroUsd,
		supplyCostMicroUsd: line.supplyCostMicroUsd,
	};
}

export function volumeEvidenceBundle(
	source: VolumeSource,
	line: Pick<BillingLineItem, 'id' | 'contentDigest'>,
	readings: readonly MachineVolumeReading[],
	attestation: VolumeAttestation,
	reconciledAt: Date
): VolumeEvidenceBundle {
	return {
		kind: 'volume',
		lineItemId: line.id,
		lineContentDigest: line.contentDigest,
		createdAt: reconciledAt.toISOString(),
		source,
		attestation: volumeAttestationEvidence(attestation, reconciledAt),
		readings: readings.map(
			({ sampledAt, sizeGiB, signerPublicKey, signature }) => ({
				sampledAt: sampledAt.toISOString(),
				sizeGiB,
				signerPublicKey,
				signature,
			})
		),
	};
}

export function volumeAttestationEvidence(
	attestation: VolumeAttestation,
	reconciledAt: Date
): VolumeEvidenceBundle['attestation'] {
	return {
		storageMillis: attestation.storageMillis.toString(),
		...chargeEvidence(attestation, reconciledAt),
	};
}
