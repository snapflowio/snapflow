/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createPublicKey, verify } from 'node:crypto';
import { canonicalJson } from '../../../common/utils/canonical-json.util';
import { millisecondsBetween } from '../../../common/utils/time.util';
import type { Job } from '../../../machine-job/entities/job.entity';
import { hexDigest } from '../../../verification/utils/inventory-digest.util';
import {
	MACHINE_QUALIFICATION_CHECK,
	MACHINE_QUALIFICATION_POLICY,
	MACHINE_QUALIFICATION_REASON,
	MACHINE_QUALIFICATION_WORK_METRICS,
} from '../../constants/machine-qualification.constants';
import type { MachineQualificationEvidenceEnvelope } from '../../dto/contract/machine-qualification.dto';
import type { Machine } from '../../entities/machine.entity';
import type { MachineQualificationChallenge } from '../../entities/machine-qualification-challenge.entity';
import { withinMachineClock } from '../machine-clock.util';
import { machineQualificationInputFingerprint } from './machine-qualification.util';

type MachineQualificationReason =
	(typeof MACHINE_QUALIFICATION_REASON)[keyof typeof MACHINE_QUALIFICATION_REASON];

interface QualificationEvidenceContext {
	challenge: MachineQualificationChallenge;
	job: Job;
	machine: Machine | null;
	observedAt: Date;
}

export function validateQualificationEvidence(
	context: QualificationEvidenceContext,
	envelope: MachineQualificationEvidenceEnvelope
): MachineQualificationReason {
	const { challenge, machine } = context;
	const { payload, signature } = envelope;
	const binding = bindingReason(context, envelope);
	if (binding) return binding;
	const actualChecks = new Set(
		payload.checkResults.map(({ checkId }) => checkId)
	);
	if (
		actualChecks.size !== challenge.requestedCheckIds.length ||
		payload.checkResults.length !== challenge.requestedCheckIds.length ||
		challenge.requestedCheckIds.some((checkId) => !actualChecks.has(checkId)) ||
		payload.checkResults.some(
			({ checkId, passed }) =>
				!passed && checkId !== MACHINE_QUALIFICATION_CHECK.ISOLATION_PROBE
		)
	) {
		return MACHINE_QUALIFICATION_REASON.CHECK_FAILED;
	}
	if (!workConsistent(context, payload)) {
		return MACHINE_QUALIFICATION_REASON.WORK_INCONSISTENT;
	}
	if (!machine?.identityPublicKey)
		return MACHINE_QUALIFICATION_REASON.WRONG_KEY;
	let publicKey: ReturnType<typeof createPublicKey>;
	try {
		publicKey = createPublicKey(machine.identityPublicKey);
	} catch {
		return MACHINE_QUALIFICATION_REASON.WRONG_KEY;
	}
	const valid = verify(
		null,
		Buffer.from(canonicalJson(payload), 'utf8'),
		publicKey,
		Buffer.from(signature, 'base64url')
	);
	return valid
		? MACHINE_QUALIFICATION_REASON.ACCEPTED
		: MACHINE_QUALIFICATION_REASON.SIGNATURE_INVALID;
}

export function isolationProbeFailure({
	payload,
}: MachineQualificationEvidenceEnvelope): string | null {
	const probe = payload.checkResults.find(
		({ checkId }) => checkId === MACHINE_QUALIFICATION_CHECK.ISOLATION_PROBE
	);
	return probe && !probe.passed ? probe.reasonCode : null;
}

export function qualificationFailures(
	challenge: MachineQualificationChallenge,
	envelope: MachineQualificationEvidenceEnvelope | null,
	reason: string
): string[] {
	if (!envelope || reason !== MACHINE_QUALIFICATION_REASON.CHECK_FAILED) {
		return [reason];
	}
	const passed = new Set(
		envelope.payload.checkResults
			.filter((result) => result.passed)
			.map(({ checkId }) => checkId)
	);
	const failed = challenge.requestedCheckIds.filter(
		(checkId) => !passed.has(checkId)
	);
	return failed.length > 0 ? failed : [reason];
}

function workConsistent(
	{ challenge, observedAt }: QualificationEvidenceContext,
	payload: MachineQualificationEvidenceEnvelope['payload']
): boolean {
	const metricsMatch = challenge.requestedCheckIds.every((checkId) => {
		const metric = MACHINE_QUALIFICATION_WORK_METRICS.get(checkId);
		return (
			metric === undefined ||
			payload.metrics[metric] === challenge.workLimits[metric]
		);
	});
	const spentMilliseconds = payload.checkResults.reduce(
		(total, { durationMs }) => total + durationMs,
		0
	);
	return (
		metricsMatch &&
		spentMilliseconds <= millisecondsBetween(challenge.issuedAt, observedAt)
	);
}

function bindingReason(
	context: QualificationEvidenceContext,
	{ payload }: MachineQualificationEvidenceEnvelope
): MachineQualificationReason | null {
	const { challenge, job, machine, observedAt } = context;
	const issuedAt = new Date(payload.issuedAt);
	const completedAt = new Date(payload.completedAt);
	if (challenge.expiresAt <= observedAt) {
		return MACHINE_QUALIFICATION_REASON.EXPIRED;
	}
	if (
		payload.challengeId !== challenge.id ||
		payload.machineId !== challenge.machineId ||
		payload.requestDigest !== challenge.requestDigest ||
		issuedAt.getTime() !== challenge.issuedAt.getTime() ||
		!withinMachineClock(completedAt, issuedAt, observedAt)
	) {
		return MACHINE_QUALIFICATION_REASON.MALFORMED_EVIDENCE;
	}
	if (
		payload.sessionId !== challenge.machineSessionId ||
		payload.sessionGeneration !== challenge.machineSessionGeneration ||
		job.acceptedSessionId !== challenge.machineSessionId
	) {
		return MACHINE_QUALIFICATION_REASON.WRONG_SESSION;
	}
	if (
		!machine?.identityPublicKey ||
		payload.machineKeyId !== challenge.machineKeyId
	) {
		return MACHINE_QUALIFICATION_REASON.WRONG_KEY;
	}
	if (payload.audience !== MACHINE_QUALIFICATION_POLICY.AUDIENCE) {
		return MACHINE_QUALIFICATION_REASON.WRONG_AUDIENCE;
	}
	if (
		hexDigest(payload.nonce) !== challenge.nonceDigest ||
		payload.inputFingerprint !== challenge.inputFingerprint ||
		payload.environmentFingerprint !== challenge.inputFingerprint ||
		machineQualificationInputFingerprint(machine) !==
			challenge.inputFingerprint ||
		payload.releaseDigest !== challenge.releaseDigest ||
		(payload.hypervisorVersion ?? null) !== challenge.hypervisorVersion
	) {
		return MACHINE_QUALIFICATION_REASON.WRONG_ENVIRONMENT;
	}
	return null;
}
