/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { z } from 'zod';
import {
	SHA256_DIGEST_PATTERN,
	sha256Digest,
} from '../../../usage/schemas/machine-usage-envelope.schema';
import { GUEST_RELEASE } from '../../constants/benchmark-policy.constants';
import { sha256 } from '../nonce-stream.util';

const descriptorSchema = z.object({
	mediaType: z.string(),
	digest: sha256Digest,
	artifactType: z.string().optional(),
	annotations: z.record(z.string(), z.string()).optional(),
	platform: z
		.object({
			os: z.string(),
			architecture: z.string(),
		})
		.optional(),
});

const indexSchema = z.object({
	mediaType: z.literal(GUEST_RELEASE.INDEX_MEDIA_TYPE),
	artifactType: z.string().optional(),
	manifests: z.array(descriptorSchema),
});

export type OciIndex = z.infer<typeof indexSchema>;

export function isSha256Digest(value: string): boolean {
	return SHA256_DIGEST_PATTERN.test(value);
}

export function contentMatchesDigest(
	content: Uint8Array,
	digest: string
): boolean {
	return (
		isSha256Digest(digest) &&
		`${GUEST_RELEASE.DIGEST_PREFIX}${sha256(content).toString('hex')}` ===
			digest
	);
}

export function parseOciIndex(content: Uint8Array): OciIndex | null {
	try {
		const parsed = indexSchema.safeParse(
			JSON.parse(Buffer.from(content).toString('utf8'))
		);
		return parsed.success ? parsed.data : null;
	} catch {
		return null;
	}
}

export function benchmarkIndexDigest(release: OciIndex): string | null {
	const benchmarks = release.manifests.filter(
		(descriptor) =>
			descriptor.annotations?.[GUEST_RELEASE.ARTIFACT_ANNOTATION] ===
			GUEST_RELEASE.BENCHMARK_ARTIFACT
	);
	const [benchmark] = benchmarks;
	if (
		benchmarks.length !== 1 ||
		!benchmark ||
		benchmark.mediaType !== GUEST_RELEASE.INDEX_MEDIA_TYPE ||
		benchmark.artifactType !== GUEST_RELEASE.BENCHMARK_ARTIFACT_TYPE
	) {
		return null;
	}
	return benchmark.digest;
}

export function benchmarkPlatformDigest(
	benchmarkIndex: OciIndex,
	platform: string
): string | null {
	if (benchmarkIndex.artifactType !== GUEST_RELEASE.BENCHMARK_ARTIFACT_TYPE) {
		return null;
	}
	const images = benchmarkIndex.manifests.filter(
		(descriptor) =>
			descriptor.mediaType === GUEST_RELEASE.IMAGE_MEDIA_TYPE &&
			descriptor.platform !== undefined &&
			`${descriptor.platform.os}${GUEST_RELEASE.PLATFORM_SEPARATOR}${descriptor.platform.architecture}` ===
				platform
	);
	const [image] = images;
	return images.length === 1 && image ? image.digest : null;
}

export function imageReferenceDigest(reference: string): string | null {
	const separator = reference.lastIndexOf(
		GUEST_RELEASE.REFERENCE_DIGEST_SEPARATOR
	);
	const digest = reference.slice(
		separator + GUEST_RELEASE.REFERENCE_DIGEST_SEPARATOR.length
	);
	return separator >= 0 && isSha256Digest(digest) ? digest : null;
}
