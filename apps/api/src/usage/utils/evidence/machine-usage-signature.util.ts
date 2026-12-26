/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createPublicKey, verify } from 'node:crypto';
import { sha256Hex } from '../../../common/utils/sha256.util';
import { MACHINE_USAGE_SIGNATURE_DOMAIN } from '../../../machine/constants/machine-usage.constants';
import type { MachineUsageReceiptEnvelope } from '../../schemas/machine-usage-envelope.schema';

const ED25519_SIGNATURE_BYTES = 64;
const ED25519_BASE64URL_LENGTH = 86;

function machineUsageSignaturePayload(
	machineId: string,
	input: MachineUsageReceiptEnvelope
): string {
	return frameSignatureFields([
		MACHINE_USAGE_SIGNATURE_DOMAIN,
		machineId,
		input.placementId,
		input.workloadId,
		input.assignmentGeneration.toString(),
		input.fencingToken,
		input.generationId,
		input.sequence,
		input.previousDigest,
		input.sampledAt,
		input.state,
		input.runningMillis,
		input.internetEgressBytes,
		input.internetIngressBytes,
		input.hostEgressBytes,
		input.hostIngressBytes,
		input.tapEgressBytes,
		input.tapIngressBytes,
		input.cpu.toString(),
		input.memoryGiB.toString(),
		input.diskGiB.toString(),
		input.gpu.toString(),
	]);
}

export function machineUsagePayloadDigest(
	machineId: string,
	input: MachineUsageReceiptEnvelope
): string {
	return sha256Hex(machineUsageSignaturePayload(machineId, input));
}

export function machineUsageSignatureIsValid(
	machineId: string,
	publicKey: string,
	input: MachineUsageReceiptEnvelope
): boolean {
	return machineSignatureIsValid(
		publicKey,
		machineUsageSignaturePayload(machineId, input),
		input.signature
	);
}

export function machineSignatureIsValid(
	publicKey: string,
	payload: string,
	encodedSignature: string
): boolean {
	if (encodedSignature.length !== ED25519_BASE64URL_LENGTH) return false;
	const signature = Buffer.from(encodedSignature, 'base64url');
	return (
		signature.length === ED25519_SIGNATURE_BYTES &&
		signature.toString('base64url') === encodedSignature &&
		verify(null, Buffer.from(payload), createPublicKey(publicKey), signature)
	);
}

export function frameSignatureFields(fields: readonly string[]): string {
	return fields
		.map((field) => `${Buffer.byteLength(field, 'utf8')}:${field}`)
		.join('');
}
