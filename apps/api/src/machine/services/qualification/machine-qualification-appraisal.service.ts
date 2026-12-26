/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import {
	MILLISECONDS_PER_HOUR,
	MILLISECONDS_PER_SECOND,
} from '@snapflow/schemas/common/constants/time.constants';
import {
	BillingLedgerAccountCode,
	BillingLedgerDescriptionCode,
	BillingLedgerSourceType,
} from '../../../billing/constants/billing.constants';
import { BillingLedgerService } from '../../../billing/services/ledger/billing-ledger.service';
import {
	platformAccount,
	supplierAccruedAccount,
} from '../../../billing/utils/ledger/billing-ledger-accounts.util';
import { LedgerPostingBuilder } from '../../../billing/utils/ledger/ledger-posting-builder.util';
import { canonicalJsonDigest } from '../../../common/utils/canonical-json.util';
import { addMilliseconds } from '../../../common/utils/time.util';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import type { Job } from '../../../machine-job/entities/job.entity';
import { JobType } from '../../../machine-job/enums/job-type.enum';
import { MachineListing } from '../../../marketplace/entities/machine-listing.entity';
import { MachinePriceCard } from '../../../marketplace/entities/machine-price-card.entity';
import {
	priceUsage,
	usageQuantities,
	usageRates,
} from '../../../marketplace/utils/pricing/pricing.util';
import { enqueueMachineCheckFailed } from '../../../notification/utils/notice-outbox.util';
import { benchmarkHold } from '../../../verification/queries/verification.query';
import { MachineCheck } from '../../constants/machine-check.constants';
import {
	MACHINE_QUALIFICATION_CANARY_SHAPE,
	MACHINE_QUALIFICATION_CHECK,
	MACHINE_QUALIFICATION_POLICY,
	MACHINE_QUALIFICATION_REASON,
	MACHINE_QUALIFICATION_STATE,
	MACHINE_QUALIFICATION_VERDICT,
} from '../../constants/machine-qualification.constants';
import type { JobResult } from '../../dto/contract/job-result.dto';
import type { MachineQualificationEvidenceEnvelope } from '../../dto/contract/machine-qualification.dto';
import { Machine } from '../../entities/machine.entity';
import { MachineQualificationChallenge } from '../../entities/machine-qualification-challenge.entity';
import { MachineQualificationEvidence } from '../../entities/machine-qualification-evidence.entity';
import { MachineCheckFailedEvent } from '../../events/machine-check-failed.event';
import {
	isolationProbeFailure,
	qualificationFailures,
	validateQualificationEvidence,
} from '../../utils/qualification/machine-qualification-evidence.util';

const CANARY_RUNNING_MILLIS = BigInt(
	MACHINE_QUALIFICATION_POLICY.MAXIMUM_DURATION_SECONDS *
		MILLISECONDS_PER_SECOND
);

@Injectable()
export class MachineQualificationAppraisalService {
	constructor(private readonly ledger: BillingLedgerService) {}

	async appraise(
		manager: EntityManager,
		job: Job,
		resultMetadata: JobResult | undefined,
		observedAt: Date
	): Promise<void> {
		if (job.type !== JobType.QUALIFY_MACHINE) return;
		const challenge = await manager.findOne(
			MachineQualificationChallenge,
			{ id: job.resourceId, machineId: job.machineId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		if (challenge?.state !== MACHINE_QUALIFICATION_STATE.PENDING) return;
		const envelope = resultMetadata?.qualifyMachine;
		const machine = await manager.findOne(Machine, { id: job.machineId });
		if (!envelope) {
			const reason = MACHINE_QUALIFICATION_REASON.MALFORMED_EVIDENCE;
			complete(challenge, reason, observedAt);
			await this.recordFailure(
				manager,
				machine,
				MachineCheck.QUALIFICATION,
				qualificationFailures(challenge, null, reason),
				observedAt
			);
			return;
		}
		const reason = validateQualificationEvidence(
			{ challenge, job, machine, observedAt },
			envelope
		);
		const accepted = reason === MACHINE_QUALIFICATION_REASON.ACCEPTED;
		manager.persist(
			evidenceRecord(challenge, envelope, accepted, reason, observedAt)
		);
		complete(challenge, reason, observedAt);
		if (!accepted) {
			await this.recordFailure(
				manager,
				machine,
				MachineCheck.QUALIFICATION,
				qualificationFailures(challenge, envelope, reason),
				observedAt
			);
		}
		const isolationFailure = accepted ? isolationProbeFailure(envelope) : null;
		if (isolationFailure) {
			await this.recordFailure(
				manager,
				machine,
				MachineCheck.ISOLATION,
				[isolationFailure],
				observedAt
			);
		}
		if (
			accepted &&
			challenge.requestedCheckIds.includes(
				MACHINE_QUALIFICATION_CHECK.CANARY_MICROVM
			) &&
			machine?.organizationId &&
			machine.restrictedAt === null &&
			(await benchmarkHold(manager, machine, observedAt)) === null
		) {
			await this.creditCanary(
				manager,
				machine.organizationId,
				challenge,
				observedAt
			);
		}
	}

	private async recordFailure(
		manager: EntityManager,
		machine: Machine | null,
		check: MachineCheck,
		failures: string[],
		observedAt: Date
	): Promise<void> {
		if (!machine?.organizationId) return;
		await enqueueMachineCheckFailed(
			manager,
			new MachineCheckFailedEvent(
				machine.organizationId,
				machine.id,
				check,
				failures,
				observedAt
			)
		);
	}

	private async creditCanary(
		manager: EntityManager,
		hostOrganizationId: string,
		challenge: MachineQualificationChallenge,
		observedAt: Date
	): Promise<void> {
		const paidSince = addMilliseconds(
			observedAt,
			-MACHINE_QUALIFICATION_POLICY.QUALIFICATION_TTL_HOURS *
				MILLISECONDS_PER_HOUR
		);
		const recentlyPaid = await manager.findOne(
			MachineQualificationChallenge,
			{
				machineId: challenge.machineId,
				id: { $ne: challenge.id },
				completedAt: { $gt: paidSince },
				canaryCreditMicroUsd: { $gt: '0' },
			},
			{ fields: ['id'] }
		);
		if (recentlyPaid) return;
		const creditMicroUsd = await this.canaryCredit(
			manager,
			challenge.machineId
		);
		if (!creditMicroUsd.isPositive()) return;
		challenge.canaryCreditMicroUsd = creditMicroUsd.toString();
		await this.ledger.post(
			manager,
			LedgerPostingBuilder.for({
				sourceType: BillingLedgerSourceType.QUALIFICATION_CREDIT,
				descriptionCode:
					BillingLedgerDescriptionCode.QUALIFICATION_CREDIT_GRANTED,
				sourceReference: challenge.id,
				effectiveAt: observedAt,
				metadata: { machineId: challenge.machineId },
			})
				.debit(
					platformAccount(
						BillingLedgerAccountCode.PLATFORM_QUALIFICATION_EXPENSE
					),
					creditMicroUsd
				)
				.credit(supplierAccruedAccount(hostOrganizationId), creditMicroUsd)
				.build()
		);
	}

	private async canaryCredit(
		manager: EntityManager,
		machineId: string
	): Promise<MicroUsd> {
		const listing = await manager.findOne(MachineListing, {
			machineId: machineId,
		});
		if (!listing?.currentPriceCardId) return MicroUsd.ZERO;
		const card = await manager.findOneOrFail(MachinePriceCard, {
			id: listing.currentPriceCardId,
		});
		const supply = usageRates(card, MACHINE_QUALIFICATION_CANARY_SHAPE);
		return priceUsage(
			{ supply, price: supply },
			usageQuantities(
				MACHINE_QUALIFICATION_CANARY_SHAPE,
				CANARY_RUNNING_MILLIS,
				0n
			)
		).supplyCostMicroUsd;
	}
}

function evidenceRecord(
	challenge: MachineQualificationChallenge,
	{ payload, signature }: MachineQualificationEvidenceEnvelope,
	accepted: boolean,
	reason: string,
	observedAt: Date
): MachineQualificationEvidence {
	const evidence = new MachineQualificationEvidence();
	evidence.id = randomUUID();
	evidence.challengeId = challenge.id;
	evidence.canonicalPayload = payload;
	evidence.payloadDigest = canonicalJsonDigest(payload);
	evidence.signature = signature;
	evidence.signingKeyId = payload.machineKeyId;
	evidence.releaseDigest = payload.releaseDigest;
	evidence.environmentFingerprint = payload.environmentFingerprint;
	evidence.checkResults = payload.checkResults;
	evidence.metrics = payload.metrics;
	evidence.verdict = accepted
		? MACHINE_QUALIFICATION_VERDICT.ACCEPTED
		: MACHINE_QUALIFICATION_VERDICT.REJECTED;
	evidence.reasonCodes = [reason];
	evidence.receivedAt = observedAt;
	evidence.appraisedAt = observedAt;
	evidence.createdAt = observedAt;
	return evidence;
}

function complete(
	challenge: MachineQualificationChallenge,
	reason: string,
	observedAt: Date
): void {
	challenge.state =
		reason === MACHINE_QUALIFICATION_REASON.ACCEPTED
			? MACHINE_QUALIFICATION_STATE.ACCEPTED
			: MACHINE_QUALIFICATION_STATE.REJECTED;
	challenge.reasonCode = reason;
	challenge.consumedAt = observedAt;
	challenge.completedAt = observedAt;
}
