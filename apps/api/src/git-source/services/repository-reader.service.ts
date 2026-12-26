/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { posix } from 'node:path';
import { Injectable } from '@nestjs/common';
import { REPOSITORY_BROWSE_LIMITS } from '@snapflow/schemas/service/constants/repository-browse.constants';
import { RepositoryEntryType } from '@snapflow/schemas/service/enums/repository-entry-type.enum';
import { GitProviderService } from '../../git-provider/services/git-provider.service';
import { GitRepositoryService } from '../../git-provider/services/git-repository.service';
import {
	type GitCheckout,
	type GitProviderSource,
	type GitSource,
	GitSourceKind,
} from '../../git-provider/types/git-checkout.types';
import type { GitDirectory } from '../../git-provider/types/git-contents.types';
import type { Service } from '../../service/entities/service.entity';
import type { RepositoryContents } from '../schemas/repository-contents.schema';
import type { RepositoryFile } from '../types/repository-browser.types';
import { RemoteRepositoryBrowseService } from './remote-repository-browse.service';

const ROOT_DIRECTORY = '.';
const CONTENT_ENCODING = 'base64';

export interface RepositorySnapshot {
	service: Service;
	source: GitSource;
	checkout: GitCheckout;
}

@Injectable()
export class RepositoryReader {
	constructor(
		private readonly providers: GitProviderService,
		private readonly repositories: GitRepositoryService,
		private readonly remotes: RemoteRepositoryBrowseService
	) {}

	async directory(
		snapshot: RepositorySnapshot,
		path: string
	): Promise<GitDirectory | null> {
		const { service, source, checkout } = snapshot;
		const directory =
			source.kind === GitSourceKind.PROVIDER
				? await this.repositories.directory(
						await this.provider(service, source),
						source.repository,
						checkout.commit,
						path
					)
				: remoteDirectory(await this.browse(snapshot), path);
		return directory && (directory.entries.length > 0 || !path)
			? directory
			: null;
	}

	async file(
		snapshot: RepositorySnapshot,
		path: string
	): Promise<RepositoryFile | null> {
		const { source } = snapshot;
		if (source.kind === GitSourceKind.PROVIDER) {
			return this.providerFile(snapshot, source, path);
		}
		const { file } = await this.browse(snapshot, path);
		return file
			? {
					type: file.type,
					size: file.size,
					content:
						file.content === null
							? null
							: Buffer.from(file.content, CONTENT_ENCODING),
				}
			: null;
	}

	private async providerFile(
		{ service, checkout }: RepositorySnapshot,
		source: GitProviderSource,
		path: string
	): Promise<RepositoryFile | null> {
		const provider = await this.provider(service, source);
		const { repository } = source;
		const { commit } = checkout;
		const parent = posix.dirname(path);
		const directory = await this.repositories.directory(
			provider,
			repository,
			commit,
			parent === ROOT_DIRECTORY ? '' : parent
		);
		const entry = directory?.entries.find(
			({ name }) => name === posix.basename(path)
		);
		if (!directory || !(entry || directory.truncated)) return null;
		const type = entry?.type ?? RepositoryEntryType.FILE;
		const size = entry?.size ?? null;
		if (
			type !== RepositoryEntryType.FILE ||
			(size !== null && size > REPOSITORY_BROWSE_LIMITS.MAXIMUM_FILE_BYTES)
		) {
			return { type, size, content: null };
		}
		const file = await this.repositories.file(
			provider,
			repository,
			commit,
			path
		);
		return (
			file && {
				type,
				size: file.content?.byteLength ?? size,
				content: file.content,
			}
		);
	}

	private provider(service: Service, { providerId }: GitProviderSource) {
		return this.providers.findInOrganization(
			service.organizationId,
			providerId
		);
	}

	private browse(
		{ service, checkout }: RepositorySnapshot,
		filePath?: string
	): Promise<RepositoryContents> {
		const { url, commit, sshKeyId } = checkout;
		return this.remotes.browse(
			{ organizationId: service.organizationId, sshKeyId, url, commit },
			filePath
		);
	}
}

function remoteDirectory(
	{ tree }: RepositoryContents,
	path: string
): GitDirectory | null {
	if (!tree) return null;
	const parent = path || ROOT_DIRECTORY;
	return {
		entries: tree.entries
			.filter((entry) => posix.dirname(entry.path) === parent)
			.map((entry) => ({
				name: posix.basename(entry.path),
				type: entry.type,
				size: null,
			})),
		truncated: tree.truncated,
	};
}
