/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { registryEndpoint } from '@snapflow/schemas/registry/utils/registry-url.util';
import { z } from 'zod';
import { AUTHENTICATE_HEADER } from '../../../common/constants/oci-registry.constants';
import { errorMessage } from '../../../common/utils/error/error.util';
import {
	bearerAuthorization,
	bearerChallengeUrl,
} from '../../../common/utils/oci-registry-auth.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import type { MachineRuntimeCapabilitiesDto } from '../../../machine/dto/machine-runtime-capabilities.dto';
import { GUEST_RELEASE } from '../../constants/benchmark-policy.constants';
import type { BenchmarkImageTrust } from '../../types/benchmark.types';
import {
	benchmarkIndexDigest,
	benchmarkPlatformDigest,
	contentMatchesDigest,
	isSha256Digest,
	type OciIndex,
	parseOciIndex,
} from '../../utils/benchmark/benchmark-image.util';

type MachineGuestRelease = Pick<
	MachineRuntimeCapabilitiesDto,
	'guestReleaseDigest' | 'guestPlatforms'
>;

const AUTHORIZATION_HEADER = 'Authorization';
const ACCEPT_HEADER = 'Accept';
const UNTRUSTED: BenchmarkImageTrust = { state: 'untrusted' };
const UNRESOLVED: BenchmarkImageTrust = { state: 'unresolved' };

const tokenSchema = z
	.object({
		token: z.string().min(1).optional(),
		access_token: z.string().min(1).optional(),
	})
	.transform((value) => value.token ?? value.access_token ?? null);

function requestSignal(): AbortSignal {
	return AbortSignal.timeout(GUEST_RELEASE.REQUEST_TIMEOUT_MILLISECONDS);
}

@Injectable()
export class BenchmarkReleaseService {
	private readonly logger = new Logger(BenchmarkReleaseService.name);
	private readonly indexes = new Map<string, OciIndex>();

	constructor(private readonly config: TypedConfigService) {}

	async trustedBenchmarkImage(
		capabilities: MachineGuestRelease | null
	): Promise<BenchmarkImageTrust> {
		const releaseDigest = capabilities?.guestReleaseDigest;
		const platform = capabilities?.guestPlatforms[0];
		if (!releaseDigest || !platform || !isSha256Digest(releaseDigest)) {
			return UNTRUSTED;
		}
		const registryUrl = this.config.get('machines').guestRegistryUrl;
		if (!registryUrl) return UNRESOLVED;
		let benchmark: OciIndex | null;
		try {
			const release = await this.index(registryUrl, releaseDigest);
			const benchmarkDigest = release ? benchmarkIndexDigest(release) : null;
			benchmark = benchmarkDigest
				? await this.index(registryUrl, benchmarkDigest)
				: null;
		} catch (error: unknown) {
			this.logger.warn(
				`Could not resolve guest release ${releaseDigest}: ${errorMessage(error)}`
			);
			return UNRESOLVED;
		}
		if (!benchmark) return UNRESOLVED;
		const digest = benchmarkPlatformDigest(benchmark, platform);
		return digest ? { state: 'trusted', digest } : UNTRUSTED;
	}

	private async index(
		registryUrl: string,
		digest: string
	): Promise<OciIndex | null> {
		if (!isSha256Digest(digest)) {
			return null;
		}
		const cached = this.indexes.get(digest);
		if (cached) return cached;
		const index = await this.fetchVerifiedIndex(registryUrl, digest);
		if (index) this.indexes.set(digest, index);
		return index;
	}

	private async fetchVerifiedIndex(
		registryUrl: string,
		digest: string
	): Promise<OciIndex | null> {
		const response = await this.pull(
			`${registryEndpoint(registryUrl)}/v2/${GUEST_RELEASE.REPOSITORY}/manifests/${digest}`
		);
		if (response.status === HttpStatus.NOT_FOUND) {
			await response.body?.cancel();
			return null;
		}
		if (!response.ok) {
			await response.body?.cancel();
			throw new Error(
				`Guest release registry answered ${response.status} for ${digest}`
			);
		}
		const content = new Uint8Array(await response.arrayBuffer());
		if (
			content.byteLength > GUEST_RELEASE.MAXIMUM_INDEX_BYTES ||
			!contentMatchesDigest(content, digest)
		) {
			return null;
		}
		return parseOciIndex(content);
	}

	private async pull(url: string): Promise<Response> {
		const anonymous = await this.fetchIndex(url, null);
		if (anonymous.status !== HttpStatus.UNAUTHORIZED) {
			return anonymous;
		}
		const tokenUrl = bearerChallengeUrl(
			anonymous.headers.get(AUTHENTICATE_HEADER)
		);
		await anonymous.body?.cancel();
		if (!tokenUrl) {
			throw new Error('Guest release registry requires credentials');
		}
		const tokenResponse = await fetch(tokenUrl, {
			signal: requestSignal(),
		});
		if (!tokenResponse.ok) {
			await tokenResponse.body?.cancel();
			throw new Error(
				`Guest release registry token request answered ${tokenResponse.status}`
			);
		}
		const token = tokenSchema.parse(await tokenResponse.json());
		if (!token) {
			throw new Error('Guest release registry issued no pull token');
		}
		return this.fetchIndex(url, token);
	}

	private fetchIndex(url: string, token: string | null): Promise<Response> {
		const headers: Record<string, string> = {
			[ACCEPT_HEADER]: GUEST_RELEASE.INDEX_MEDIA_TYPE,
		};
		if (token) {
			headers[AUTHORIZATION_HEADER] = bearerAuthorization(token);
		}
		return fetch(url, { headers, signal: requestSignal() });
	}
}
