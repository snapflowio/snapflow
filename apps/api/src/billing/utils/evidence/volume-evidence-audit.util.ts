/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { canonicalJson } from '../../../common/utils/canonical-json.util';
import type { MicroUsd } from '../../../common/values/micro-usd.value';
import { machineVolumeReadingIsValid } from '../../../usage/utils/evidence/machine-volume-reading.util';
import { BillingLineSourceType } from '../../constants/billing.constants';
import { BillingAuditFailure } from '../../constants/billing-audit.constants';
import type { BillingLineItem } from '../../entities/billing-line-item.entity';
import type { VolumeEvidenceBundle } from '../../schemas/billing-evidence-bundle.schema';
import type { BillingLinePricing } from '../../types/billing-line.types';
import { assertEvidence, auditLinePrice } from './evidence-audit.util';
import {
	attestVolumeWindow,
	volumeAttestationEvidence,
} from './volume-evidence.util';

export function auditVolumeEvidence(
	line: BillingLineItem,
	payload: VolumeEvidenceBundle,
	pricing: BillingLinePricing
): MicroUsd {
	const { source, attestation } = payload;
	assertEvidence(
		line.sourceType === BillingLineSourceType.VOLUME_USAGE_PERIOD &&
			line.sourceId === source.usagePeriodId &&
			line.machineId === source.machineId &&
			line.periodStart.toISOString() === source.startAt &&
			line.periodEnd.toISOString() === source.endAt &&
			pricing.priceCardId === source.priceCardId &&
			pricing.terms.supply.diskGibMonthMicroUsd.toString() ===
				source.supplyDiskGibMonthMicroUsd &&
			pricing.terms.price.diskGibMonthMicroUsd.toString() ===
				source.priceDiskGibMonthMicroUsd,
		BillingAuditFailure.EVIDENCE_REFERENCE_MISMATCH,
		'volume source differs'
	);
	auditLinePrice(line, source, pricing);
	const readings = payload.readings.map((reading) => ({
		...reading,
		machineId: source.machineId,
		volumeId: source.volumeId,
		sampledAt: new Date(reading.sampledAt),
	}));
	assertEvidence(
		readings.every(
			(reading, index) =>
				machineVolumeReadingIsValid(reading.signerPublicKey, reading) &&
				(index === 0 || readings[index - 1].sampledAt < reading.sampledAt)
		),
		BillingAuditFailure.MACHINE_EVIDENCE_INVALID,
		'volume readings are unordered or not signed by the machine'
	);
	const attested = attestVolumeWindow(source, pricing.terms, readings);
	assertEvidence(
		canonicalJson(
			volumeAttestationEvidence(attested, new Date(attestation.reconciledAt))
		) === canonicalJson(attestation),
		BillingAuditFailure.ATTESTATION_MISMATCH,
		'volume attestation differs'
	);
	return attested.charged.priceMicroUsd;
}
