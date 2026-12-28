/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MICROSECONDS_PER_MILLISECOND } from '@snapflow/schemas/common/constants/time.constants';
import type { SpeedtestReceipt } from '../../../machine/dto/contract/benchmark-result.dto';
import {
	BENCHMARK_POLICY,
	BENCHMARK_PROTOCOL,
	SPEEDTEST_TOKEN,
} from '../../constants/benchmark-policy.constants';
import {
	BENCHMARK_FAILURE,
	type BenchmarkFailure,
} from '../../enums/benchmark-failure-code.enum';
import { SpeedtestDirection } from '../../enums/speedtest-direction.enum';
import type { EdgeIdentityKey } from '../../types/benchmark.types';
import { verifyEd25519 } from '../benchmark/benchmark-signature.util';
import { decodedBytes } from '../proof/benchmark-verification.util';

const RECEIPT_FIELD_SEPARATOR = '\n';
const MEDIAN_PAIR_SIZE = 2;

interface SpeedtestWindow {
	tokens: readonly string[];
	notBefore: Date;
	notAfter: Date;
}

export type ReceiptSpan = Pick<
	SpeedtestReceipt,
	| 'bytes'
	| 'measuredBytes'
	| 'minRttMicros'
	| 'smoothedRttMicros'
	| 'rttVarianceMicros'
	| 'retransmittedSegments'
	| 'sentSegments'
> & {
	startedAtMillis: number;
	finishedAtMillis: number;
	measuredStartedAtMillis: number;
};

function receiptSpan(receipt: SpeedtestReceipt): ReceiptSpan {
	return {
		bytes: receipt.bytes,
		startedAtMillis: Date.parse(receipt.startedAt),
		finishedAtMillis: Date.parse(receipt.finishedAt),
		measuredBytes: receipt.measuredBytes,
		measuredStartedAtMillis: Date.parse(receipt.measuredStartedAt),
		minRttMicros: receipt.minRttMicros,
		smoothedRttMicros: receipt.smoothedRttMicros,
		rttVarianceMicros: receipt.rttVarianceMicros,
		retransmittedSegments: receipt.retransmittedSegments,
		sentSegments: receipt.sentSegments,
	};
}

function speedtestReceiptMessage(
	token: string,
	direction: string,
	span: ReceiptSpan
): Buffer {
	return Buffer.from(
		[
			BENCHMARK_PROTOCOL.SPEEDTEST_RECEIPT_DOMAIN,
			token,
			direction,
			span.bytes,
			span.startedAtMillis,
			span.finishedAtMillis,
			span.measuredBytes,
			span.measuredStartedAtMillis,
			span.minRttMicros,
			span.smoothedRttMicros,
			span.rttVarianceMicros,
			span.retransmittedSegments,
			span.sentSegments,
		].join(RECEIPT_FIELD_SEPARATOR),
		'utf8'
	);
}

export function verifySpeedtestReceipt(
	receipt: SpeedtestReceipt,
	window: SpeedtestWindow,
	edgeKeys: ReadonlyMap<string, EdgeIdentityKey>
): ReceiptSpan | null {
	const span = receiptSpan(receipt);
	const edgeKey = edgeKeys.get(receipt.edgeKeyId);
	if (!edgeKey) return null;
	if (
		span.finishedAtMillis <= span.startedAtMillis ||
		span.startedAtMillis < window.notBefore.getTime() ||
		span.finishedAtMillis > window.notAfter.getTime()
	) {
		return null;
	}
	const signed = window.tokens.some((token) =>
		verifyEd25519(
			edgeKey.publicKeyPem,
			speedtestReceiptMessage(token, receipt.direction, span),
			decodedBytes(receipt.signature)
		)
	);
	return signed ? span : null;
}

function carriedBytes(spans: readonly ReceiptSpan[]): number {
	return spans.reduce((total, span) => total + span.bytes, 0);
}

function throughputMbps(spans: readonly ReceiptSpan[]): number | null {
	const bytes = spans.reduce(
		(total, span) => total + BigInt(span.measuredBytes),
		0n
	);
	const startedAt = Math.min(
		...spans.map((span) => span.measuredStartedAtMillis)
	);
	const finishedAt = Math.max(...spans.map((span) => span.finishedAtMillis));
	if (bytes === 0n || finishedAt <= startedAt) return null;
	return Number(
		(bytes * BigInt(BENCHMARK_POLICY.BITS_PER_BYTE)) /
			BigInt(
				(finishedAt - startedAt) *
					BENCHMARK_POLICY.BITS_PER_MEGABIT_PER_MILLISECOND
			)
	);
}

function median(values: readonly number[]): number {
	const sorted = [...values].sort((left, right) => left - right);
	const middle = Math.floor(sorted.length / MEDIAN_PAIR_SIZE);
	return sorted.length % MEDIAN_PAIR_SIZE === 0
		? (sorted[middle - 1] + sorted[middle]) / MEDIAN_PAIR_SIZE
		: sorted[middle];
}

interface SpeedtestLatency {
	minRttMs: number;
	loadedRttMs: number;
	jitterMs: number;
}

function speedtestLatency(spans: readonly ReceiptSpan[]): SpeedtestLatency {
	return {
		minRttMs:
			Math.min(...spans.map((span) => span.minRttMicros)) /
			MICROSECONDS_PER_MILLISECOND,
		loadedRttMs:
			median(spans.map((span) => span.smoothedRttMicros)) /
			MICROSECONDS_PER_MILLISECOND,
		jitterMs:
			median(spans.map((span) => span.rttVarianceMicros)) /
			MICROSECONDS_PER_MILLISECOND,
	};
}

export interface SpeedtestResult extends SpeedtestLatency {
	downlinkMbps: number;
	uplinkMbps: number;
}

type SpeedtestVerification =
	| { verified: true; result: SpeedtestResult }
	| { verified: false; failure: BenchmarkFailure };

export function verifySpeedtests(
	receipts: readonly SpeedtestReceipt[],
	window: SpeedtestWindow & { minimumDirectionBytes: number },
	edgeKeys: ReadonlyMap<string, EdgeIdentityKey>
): SpeedtestVerification {
	const downloads: ReceiptSpan[] = [];
	const uploads: ReceiptSpan[] = [];
	const signatures = new Set<string>();
	const bytesByEdge = new Map<string, bigint>();
	for (const receipt of receipts) {
		const span = verifySpeedtestReceipt(receipt, window, edgeKeys);
		const { signature } = receipt;
		const edgeBytes =
			(bytesByEdge.get(receipt.edgeKeyId) ?? 0n) + BigInt(receipt.bytes);
		if (
			!span ||
			signatures.has(signature) ||
			edgeBytes > SPEEDTEST_TOKEN.BYTE_BUDGET
		) {
			return { verified: false, failure: BENCHMARK_FAILURE.SPEEDTEST_INVALID };
		}
		signatures.add(signature);
		bytesByEdge.set(receipt.edgeKeyId, edgeBytes);
		(receipt.direction === SpeedtestDirection.DOWNLOAD
			? downloads
			: uploads
		).push(span);
	}
	const downlinkMbps = throughputMbps(downloads);
	const uplinkMbps = throughputMbps(uploads);
	if (
		downlinkMbps === null ||
		uplinkMbps === null ||
		Math.min(carriedBytes(downloads), carriedBytes(uploads)) <
			window.minimumDirectionBytes
	) {
		return { verified: false, failure: BENCHMARK_FAILURE.SPEEDTEST_MISSING };
	}
	return {
		verified: true,
		result: {
			downlinkMbps,
			uplinkMbps,
			...speedtestLatency([...downloads, ...uploads]),
		},
	};
}
