/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { REPOSITORY_BROWSE_LIMITS } from '@snapflow/schemas/service/constants/repository-browse.constants';
import type * as z from 'zod';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { OutboundResponseSizeError } from '../../infra/outbound/exceptions/outbound-response-size.exception';
import type { OutboundPolicy } from '../../infra/outbound/types/outbound.types';
import {
	type OutboundFetch,
	outboundFetch,
} from '../../infra/outbound/utils/outbound-fetch.util';
import { OutboundHttpClient } from '../../infra/outbound/utils/outbound-http-client.util';
import {
	GIT_READ_RETRY,
	GIT_REFERENCES,
	GIT_REQUEST,
} from '../constants/git-provider.constants';
import { GitResponseError } from '../exceptions/git-response.exception';
import type { GitFile } from '../types/git-contents.types';
import { hasNextLink } from '../utils/git-page.util';
import {
	gitRequestError,
	nullWhenMissing,
	responseStatus,
} from '../utils/git-request-error.util';

interface GitJsonResponse<Data> {
	data: Data;
	hasNext: boolean;
}

export enum GitWriteMethod {
	POST = 'POST',
	PUT = 'PUT',
	PATCH = 'PATCH',
}

export interface GitWrite {
	method: GitWriteMethod;
	body: unknown;
}

const JSON_MEDIA_TYPE = 'application/json';

@Injectable()
export class GitHttpService implements OnApplicationShutdown {
	readonly fetch: OutboundFetch;
	readonly fetchReferences: OutboundFetch;
	private readonly fetchFile: OutboundFetch;
	private readonly client: OutboundHttpClient;

	constructor(config: TypedConfigService) {
		const { allowHttp, allowedCidrs } = config.get('webhooks');
		this.client = new OutboundHttpClient({
			allowHttp,
			allowedCidrs,
			totalTimeoutMilliseconds: GIT_REQUEST.TIMEOUT_MILLISECONDS,
			readRetry: GIT_READ_RETRY,
		});
		this.fetch = outboundFetch(this.client, GIT_REQUEST.MAXIMUM_RESPONSE_BYTES);
		this.fetchReferences = outboundFetch(
			this.client,
			GIT_REFERENCES.MAXIMUM_BYTES
		);
		this.fetchFile = outboundFetch(
			this.client,
			REPOSITORY_BROWSE_LIMITS.MAXIMUM_FILE_BYTES
		);
	}

	get policy(): OutboundPolicy {
		return this.client.policy;
	}

	onApplicationShutdown(): Promise<void> {
		return this.client.close();
	}

	async assertReachable(url: string): Promise<void> {
		await this.use(new URL(url).host, () => this.client.validate(url));
	}

	async use<Result>(
		server: string,
		run: () => Promise<Result>
	): Promise<Result> {
		try {
			return await run();
		} catch (error) {
			throw gitRequestError(error, server);
		}
	}

	json<Schema extends z.ZodType>(
		url: URL,
		accessToken: string,
		schema: Schema
	): Promise<GitJsonResponse<z.output<Schema>>> {
		return this.use(url.host, () => this.readJson(url, accessToken, schema));
	}

	jsonIfFound<Schema extends z.ZodType>(
		url: URL,
		accessToken: string,
		schema: Schema
	): Promise<GitJsonResponse<z.output<Schema>> | null> {
		return this.use(url.host, () =>
			nullWhenMissing(() => this.readJson(url, accessToken, schema))
		);
	}

	jsonOrStatus<Schema extends z.ZodType>(
		url: URL,
		accessToken: string,
		schema: Schema,
		statuses: ReadonlySet<number>
	): Promise<GitJsonResponse<z.output<Schema>> | number> {
		return this.use(url.host, async () => {
			try {
				return await this.readJson(url, accessToken, schema);
			} catch (error) {
				const status = responseStatus(error);
				if (status !== null && statuses.has(status)) return status;
				throw error;
			}
		});
	}

	write<Schema extends z.ZodType>(
		url: URL,
		accessToken: string,
		request: GitWrite,
		schema: Schema
	): Promise<z.output<Schema>> {
		return this.use(url.host, () =>
			this.sendJson(url, accessToken, request, schema)
		);
	}

	writeIfFound<Schema extends z.ZodType>(
		url: URL,
		accessToken: string,
		request: GitWrite,
		schema: Schema
	): Promise<{ data: z.output<Schema> } | null> {
		return this.use(url.host, () =>
			nullWhenMissing(async () => ({
				data: await this.sendJson(url, accessToken, request, schema),
			}))
		);
	}

	file(url: URL, accessToken: string): Promise<GitFile | null> {
		return this.use(url.host, () =>
			nullWhenMissing(() => this.readFile(url, accessToken))
		);
	}

	private async readJson<Schema extends z.ZodType>(
		url: URL,
		accessToken: string,
		schema: Schema
	): Promise<GitJsonResponse<z.output<Schema>>> {
		const response = await this.fetch(url, {
			headers: {
				...requestHeaders(accessToken),
				accept: JSON_MEDIA_TYPE,
			},
		});
		if (!response.ok) throw new GitResponseError(response);
		return {
			data: schema.parse(await response.json()),
			hasNext: hasNextLink(response.headers.get('link')),
		};
	}

	private async sendJson<Schema extends z.ZodType>(
		url: URL,
		accessToken: string,
		{ method, body }: GitWrite,
		schema: Schema
	): Promise<z.output<Schema>> {
		const response = await this.fetch(url, {
			method,
			headers: {
				...requestHeaders(accessToken),
				accept: JSON_MEDIA_TYPE,
				'content-type': JSON_MEDIA_TYPE,
			},
			body: JSON.stringify(body),
		});
		if (!response.ok) throw new GitResponseError(response);
		const text = await response.text();
		return schema.parse(text ? JSON.parse(text) : null);
	}

	private async readFile(url: URL, accessToken: string): Promise<GitFile> {
		try {
			const response = await this.fetchFile(url, {
				headers: requestHeaders(accessToken),
			});
			if (!response.ok) throw new GitResponseError(response);
			return { content: Buffer.from(await response.arrayBuffer()) };
		} catch (error) {
			if (error instanceof OutboundResponseSizeError) return { content: null };
			throw error;
		}
	}
}

function requestHeaders(accessToken: string): Record<string, string> {
	return {
		authorization: `Bearer ${accessToken}`,
		'user-agent': GIT_REQUEST.USER_AGENT,
	};
}
