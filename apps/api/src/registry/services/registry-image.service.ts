/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	HttpStatus,
	Injectable,
	ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import { LATEST_IMAGE_TAG } from '@snapflow/schemas/registry/constants/image-reference.constants';
import { ImageReference } from '@snapflow/schemas/registry/values/image-reference.value';
import { Redis } from 'ioredis';
import {
	CONTENT_DIGEST_HEADER,
	CONTENT_LENGTH_HEADER,
	MANIFEST_MEDIA_TYPES,
} from '../../common/constants/oci-registry.constants';
import { responseHeader } from '../../common/utils/oci-registry-auth.util';
import {
	OUTBOUND_GET_METHOD,
	OUTBOUND_HEAD_METHOD,
} from '../../infra/outbound/constants/outbound.constants';
import { OutboundDestinationError } from '../../infra/outbound/exceptions/outbound-destination.exception';
import type { OutboundResponse } from '../../infra/outbound/types/outbound.types';
import {
	REGISTRY_IMAGE_CACHE,
	REGISTRY_REQUEST,
} from '../constants/registry-request.constants';
import {
	PULL_ACTIONS,
	REGISTRY_SERVICE_SUBJECT,
	REGISTRY_TOKEN,
	RegistrySubjectKind,
} from '../constants/registry-token.constants';
import type { Registry } from '../entities/registry.entity';
import { REGISTRY_IMAGE_ERRORS } from '../exceptions/registry-image.exception';
import {
	type RegistryImageConfiguration,
	registryImageConfigurationSchema,
	registryImageContainerSchema,
	registryImageIndexSchema,
	registryImageManifestSchema,
	registryStoredManifestSchema,
} from '../schemas/registry-image.schema';
import { registryApiEndpoint } from '../utils/registry-match.util';
import { registrySubject } from '../utils/registry-token-scope.util';
import { EcrCredentialsService } from './access/ecr-credentials.service';
import {
	RegistryApiClient,
	type RegistryRequest,
} from './access/registry-api-client.service';
import { RegistryTokenService } from './access/registry-token.service';
import { RegistryLookupService } from './registry-lookup.service';
import { SnapshotManagerRegistryService } from './snapshot-manager-registry.service';

const ACCESS_DENIED_STATUSES: ReadonlySet<number> = new Set([
	HttpStatus.UNAUTHORIZED,
	HttpStatus.FORBIDDEN,
]);

const REDIS_EXPIRY_SECONDS = 'EX';

const MACHINE_PLATFORM = { os: 'linux', architecture: 'amd64' } as const;

const ENVIRONMENT_SEPARATOR = '=';

const MANIFESTS_PATH = 'manifests';
const BLOBS_PATH = 'blobs';

@Injectable()
export class RegistryImageService {
	constructor(
		private readonly client: RegistryApiClient,
		private readonly ecrCredentials: EcrCredentialsService,
		private readonly platformRegistry: SnapshotManagerRegistryService,
		private readonly registryTokens: RegistryTokenService,
		private readonly lookup: RegistryLookupService,
		@InjectRedis() private readonly redis: Redis
	) {}

	async pin(reference: string, registry: Registry | null): Promise<string> {
		const image = ImageReference.parse(reference);
		if (image.digest && registry && this.platformRegistry.manages(registry)) {
			return reference;
		}
		const response = await this.request(
			reference,
			registry,
			`${MANIFESTS_PATH}/${image.manifestReference ?? LATEST_IMAGE_TAG}`,
			OUTBOUND_HEAD_METHOD
		);
		const digest =
			image.digest ?? responseHeader(response, CONTENT_DIGEST_HEADER);
		if (response.status !== HttpStatus.OK || !digest) {
			throw REGISTRY_IMAGE_ERRORS.unresolved(reference, response.status);
		}
		return `${image.name}@${digest}`;
	}

	async environment(
		pinned: string,
		registry: Registry | null
	): Promise<ReadonlyMap<string, string>> {
		const { Env } = await this.configuration(pinned, registry);
		return new Map(
			(Env ?? []).map((entry) => {
				const [key = '', ...value] = entry.split(ENVIRONMENT_SEPARATOR);
				return [key, value.join(ENVIRONMENT_SEPARATOR)];
			})
		);
	}

	async configuration(
		pinned: string,
		registry: Registry | null
	): Promise<RegistryImageConfiguration> {
		if (registry) return this.readConfiguration(pinned, registry);
		const key = `${REGISTRY_IMAGE_CACHE.KEY_PREFIX}:${pinned}`;
		const cached = await this.redis.get(key);
		if (cached) {
			return registryImageContainerSchema.parse(JSON.parse(cached));
		}
		const configuration = await this.readConfiguration(pinned, null);
		const serialized = JSON.stringify(configuration);
		if (serialized.length <= REGISTRY_IMAGE_CACHE.MAXIMUM_LENGTH) {
			await this.redis.set(
				key,
				serialized,
				REDIS_EXPIRY_SECONDS,
				REGISTRY_IMAGE_CACHE.TTL_SECONDS
			);
		}
		return configuration;
	}

	async storedBytes(
		reference: string,
		registry: Registry
	): Promise<number | null> {
		const image = ImageReference.parse(reference);
		return this.manifestBytes(
			image,
			registry,
			image.manifestReference ?? LATEST_IMAGE_TAG,
			new Set()
		);
	}

	private async manifestBytes(
		image: ImageReference,
		registry: Registry,
		manifestReference: string,
		counted: Set<string>
	): Promise<number | null> {
		const response = await this.stored(image, registry, {
			path: `${MANIFESTS_PATH}/${manifestReference}`,
			method: OUTBOUND_GET_METHOD,
			maxResponseBytes: REGISTRY_REQUEST.MAXIMUM_DOCUMENT_BYTES,
		});
		if (!response || response.truncated) return null;
		const manifest = registryStoredManifestSchema.safeParse(
			parsedDocument(response.body)
		);
		if (!manifest.success) return null;
		const { config, layers = [], manifests = [] } = manifest.data;
		let bytes = response.body.length;
		for (const { digest } of manifests) {
			if (counted.has(digest)) continue;
			counted.add(digest);
			const child = await this.manifestBytes(image, registry, digest, counted);
			if (child === null) return null;
			bytes += child;
		}
		for (const { digest } of [...(config ? [config] : []), ...layers]) {
			if (counted.has(digest)) continue;
			counted.add(digest);
			const blob = await this.blobBytes(image, registry, digest);
			if (blob === null) return null;
			bytes += blob;
		}
		return bytes;
	}

	private async blobBytes(
		image: ImageReference,
		registry: Registry,
		digest: string
	): Promise<number | null> {
		const response = await this.stored(image, registry, {
			path: `${BLOBS_PATH}/${digest}`,
			method: OUTBOUND_HEAD_METHOD,
		});
		if (!response) return null;
		const bytes = Number(responseHeader(response, CONTENT_LENGTH_HEADER));
		if (!Number.isSafeInteger(bytes) || bytes < 0) {
			throw new ServiceUnavailableException(
				`${image.domain} did not report the size of ${digest} in ${image.path}`
			);
		}
		return bytes;
	}

	private async stored(
		image: ImageReference,
		registry: Registry,
		{ path, ...request }: Omit<RegistryRequest, 'url'> & { path: string }
	): Promise<OutboundResponse | null> {
		const response = await this.send(image, registry, {
			...request,
			url: `${registryApiEndpoint(registry.registryUrl)}/v2/${image.path}/${path}`,
			headers: { accept: MANIFEST_MEDIA_TYPES.join(', ') },
		});
		if (response.status === HttpStatus.NOT_FOUND) return null;
		if (response.status !== HttpStatus.OK) {
			throw new ServiceUnavailableException(
				`${image.domain} answered HTTP ${response.status} for ${path} in ${image.path}`
			);
		}
		return response;
	}

	private async readConfiguration(
		pinned: string,
		registry: Registry | null
	): Promise<RegistryImageConfiguration> {
		const { digest } = ImageReference.parse(pinned);
		const root = await this.document(
			pinned,
			registry,
			`${MANIFESTS_PATH}/${digest}`
		);
		const index = registryImageIndexSchema.safeParse(root);
		const manifest = registryImageManifestSchema.safeParse(
			index.success
				? await this.document(
						pinned,
						registry,
						`${MANIFESTS_PATH}/${platformDigest(pinned, index.data.manifests)}`
					)
				: root
		);
		if (!manifest.success) throw REGISTRY_IMAGE_ERRORS.unreadable(pinned);
		const configuration = registryImageConfigurationSchema.safeParse(
			await this.document(
				pinned,
				registry,
				`${BLOBS_PATH}/${manifest.data.config.digest}`
			)
		);
		if (!configuration.success) throw REGISTRY_IMAGE_ERRORS.unreadable(pinned);
		return configuration.data.config ?? {};
	}

	private async document(
		reference: string,
		registry: Registry | null,
		path: string
	): Promise<unknown> {
		const response = await this.request(
			reference,
			registry,
			path,
			OUTBOUND_GET_METHOD,
			REGISTRY_REQUEST.MAXIMUM_DOCUMENT_BYTES
		);
		if (response.status !== HttpStatus.OK) {
			throw REGISTRY_IMAGE_ERRORS.unresolved(reference, response.status);
		}
		if (response.truncated) {
			throw REGISTRY_IMAGE_ERRORS.oversized(reference);
		}
		try {
			return JSON.parse(response.body.toString());
		} catch {
			throw REGISTRY_IMAGE_ERRORS.unreadable(reference);
		}
	}

	private async request(
		reference: string,
		registry: Registry | null,
		path: string,
		method: string,
		maxResponseBytes?: number
	): Promise<OutboundResponse> {
		const image = ImageReference.parse(reference);
		const reader =
			registry ??
			(image.isDockerHub
				? await this.lookup.getDefaultDockerHubRegistry()
				: null);
		const response = await this.send(image, reader, {
			url: `${registryApiEndpoint(registry?.registryUrl ?? image.domain)}/v2/${image.path}/${path}`,
			method,
			headers: { accept: MANIFEST_MEDIA_TYPES.join(', ') },
			maxResponseBytes,
		}).catch((error: unknown) => {
			throw error instanceof OutboundDestinationError
				? error
				: REGISTRY_IMAGE_ERRORS.unreachable(reference, image.domain, error);
		});
		if (ACCESS_DENIED_STATUSES.has(response.status)) {
			throw registry
				? REGISTRY_IMAGE_ERRORS.credentialsRejected(reference, image.domain)
				: REGISTRY_IMAGE_ERRORS.credentialsRequired(reference, image.domain);
		}
		if (response.status === HttpStatus.TOO_MANY_REQUESTS) {
			throw REGISTRY_IMAGE_ERRORS.rateLimited(
				reference,
				image.domain,
				registry !== null
			);
		}
		return response;
	}

	private async send(
		image: ImageReference,
		registry: Registry | null,
		request: RegistryRequest
	): Promise<OutboundResponse> {
		if (!registry) return this.client.request(request, null);
		if (!this.platformRegistry.manages(registry)) {
			return this.client.request(
				request,
				await this.ecrCredentials.resolveRegistryCredentials(registry)
			);
		}
		return this.client.requestPlatform(
			request,
			await this.registryTokens.authorize(registry, {
				subject: registrySubject(
					RegistrySubjectKind.SERVICE,
					REGISTRY_SERVICE_SUBJECT
				),
				access: [{ name: image.path, actions: PULL_ACTIONS }],
				ttlSeconds: REGISTRY_TOKEN.SERVICE_TTL_SECONDS,
			})
		);
	}
}

function parsedDocument(body: Buffer): unknown {
	try {
		return JSON.parse(body.toString());
	} catch {
		return null;
	}
}

function platformDigest(
	reference: string,
	manifests: readonly {
		digest: string;
		platform?: { os: string; architecture: string };
	}[]
): string {
	const match = manifests.find(
		({ platform }) =>
			platform?.os === MACHINE_PLATFORM.os &&
			platform.architecture === MACHINE_PLATFORM.architecture
	);
	const usable = match ?? manifests.find(({ platform }) => !platform);
	if (!usable) {
		throw REGISTRY_IMAGE_ERRORS.unsupportedPlatform(
			reference,
			`${MACHINE_PLATFORM.os}/${MACHINE_PLATFORM.architecture}`
		);
	}
	return usable.digest;
}
