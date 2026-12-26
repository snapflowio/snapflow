/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { LATEST_IMAGE_TAG } from '@snapflow/schemas/registry/constants/image-reference.constants';
import { registryEndpoint } from '@snapflow/schemas/registry/utils/registry-url.util';
import { ImageReference } from '@snapflow/schemas/registry/values/image-reference.value';
import { z } from 'zod';
import {
	CONTENT_DIGEST_HEADER,
	MANIFEST_MEDIA_TYPES,
} from '../../common/constants/oci-registry.constants';
import { responseHeader } from '../../common/utils/oci-registry-auth.util';
import {
	OUTBOUND_DELETE_METHOD,
	OUTBOUND_GET_METHOD,
	OUTBOUND_HEAD_METHOD,
} from '../../infra/outbound/constants/outbound.constants';
import type { OutboundResponse } from '../../infra/outbound/types/outbound.types';
import {
	REGISTRY_REQUEST,
	REGISTRY_TAG_PAGE,
} from '../constants/registry-request.constants';
import {
	DELETE_ACTIONS,
	REGISTRY_SERVICE_SUBJECT,
	REGISTRY_TOKEN,
	RegistrySubjectKind,
} from '../constants/registry-token.constants';
import type { Registry } from '../entities/registry.entity';
import { registrySubject } from '../utils/registry-token-scope.util';
import {
	RegistryApiClient,
	type RegistryRequest,
} from './access/registry-api-client.service';
import { RegistryTokenService } from './access/registry-token.service';

const tagListSchema = z.object({
	tags: z.array(z.string()).nullish(),
});

interface RepositorySession {
	repository: string;
	registry: Registry;
}

type RepositoryRequest = Omit<RegistryRequest, 'url'> & { path: string };

@Injectable()
export class RegistryImageCleanupService {
	private readonly logger = new Logger(RegistryImageCleanupService.name);

	constructor(
		private readonly client: RegistryApiClient,
		private readonly registryTokens: RegistryTokenService
	) {}

	async deleteRepository(
		repository: string,
		registry: Registry
	): Promise<void> {
		const deleted = await this.deleteTagsExcept(repository, registry, []);
		this.logger.debug(
			`Repository ${repository} cleanup removed ${deleted} images`
		);
	}

	async deleteTagsExcept(
		repository: string,
		registry: Registry,
		keptTags: readonly string[]
	): Promise<number> {
		const keptDigests = await this.digests(
			await this.open(repository, registry),
			keptTags
		);
		const deleted = new Set<string>();
		let last: string | undefined;
		do {
			const session = await this.open(repository, registry);
			const page = await this.tagPage(session, last);
			const digests = await this.digests(
				session,
				page.tags.filter((tag) => !keptTags.includes(tag))
			);
			for (const digest of digests) {
				if (keptDigests.has(digest) || deleted.has(digest)) continue;
				await this.deleteDigest(session, digest);
				deleted.add(digest);
			}
			last = page.next;
		} while (last);
		return deleted.size;
	}

	async deleteImageFromRegistry(
		imageName: string,
		registry: Registry
	): Promise<void> {
		const image = ImageReference.parse(imageName);
		if (!image.path.includes('/')) {
			throw new Error(
				'Invalid image name format. Expected: [registry]/project/repository[:tag]'
			);
		}
		const session = await this.open(image.path, registry);
		const digest = await this.manifestDigest(
			session,
			image.manifestReference ?? LATEST_IMAGE_TAG
		);
		if (digest) await this.deleteDigest(session, digest);
		this.logger.debug(`Image ${imageName} removed from the registry`);
	}

	private async open(
		repository: string,
		registry: Registry
	): Promise<RepositorySession> {
		return {
			repository,
			registry: await this.registryTokens.authorize(registry, {
				subject: registrySubject(
					RegistrySubjectKind.SERVICE,
					REGISTRY_SERVICE_SUBJECT
				),
				access: [{ name: repository, actions: DELETE_ACTIONS }],
				ttlSeconds: REGISTRY_TOKEN.SERVICE_TTL_SECONDS,
			}),
		};
	}

	private async tagPage(
		session: RepositorySession,
		last: string | undefined
	): Promise<{ tags: string[]; next: string | undefined }> {
		const query = new URLSearchParams({
			n: String(REGISTRY_TAG_PAGE.SIZE),
			...(last && { last }),
		});
		const response = await this.request(session, {
			path: `tags/list?${query}`,
			method: OUTBOUND_GET_METHOD,
			maxResponseBytes: REGISTRY_REQUEST.MAXIMUM_DOCUMENT_BYTES,
		});
		if (!response) return { tags: [], next: undefined };
		if (response.truncated) {
			throw new Error(
				`The tag list of repository ${session.repository} is too large to read`
			);
		}
		const tags =
			tagListSchema.parse(JSON.parse(response.body.toString())).tags ?? [];
		const hasNext = REGISTRY_TAG_PAGE.NEXT_LINK_PATTERN.test(
			responseHeader(response, REGISTRY_TAG_PAGE.LINK_HEADER) ?? ''
		);
		return { tags, next: hasNext ? tags.at(-1) : undefined };
	}

	private async digests(
		session: RepositorySession,
		tags: readonly string[]
	): Promise<ReadonlySet<string>> {
		const digests = new Set<string>();
		for (const tag of tags) {
			const digest = await this.manifestDigest(session, tag);
			if (digest) digests.add(digest);
		}
		return digests;
	}

	private async manifestDigest(
		session: RepositorySession,
		reference: string
	): Promise<string | null> {
		const response = await this.request(session, {
			path: `manifests/${reference}`,
			method: OUTBOUND_HEAD_METHOD,
			headers: { accept: MANIFEST_MEDIA_TYPES.join(', ') },
		});
		if (!response) return null;
		const digest = responseHeader(response, CONTENT_DIGEST_HEADER);
		if (!digest) {
			throw new Error(
				`Registry returned no content digest for ${session.repository}:${reference}`
			);
		}
		return digest;
	}

	private async deleteDigest(
		session: RepositorySession,
		digest: string
	): Promise<void> {
		await this.request(session, {
			path: `manifests/${digest}`,
			method: OUTBOUND_DELETE_METHOD,
		});
	}

	private async request(
		{ repository, registry }: RepositorySession,
		{ path, ...request }: RepositoryRequest
	): Promise<OutboundResponse | null> {
		const url = `${registryEndpoint(registry.registryUrl)}/v2/${repository}/${path}`;
		const response = await this.client.requestPlatform(
			{ ...request, url },
			registry
		);
		if (response.status === HttpStatus.NOT_FOUND) return null;
		if (
			response.status < HttpStatus.OK ||
			response.status >= HttpStatus.AMBIGUOUS
		) {
			throw new Error(
				`Registry request ${request.method} ${url} failed with status ${response.status}`
			);
		}
		return response;
	}
}
