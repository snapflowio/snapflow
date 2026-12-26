/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { isUtf8 } from 'node:buffer';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { RepositoryEntryType } from '@snapflow/schemas/service/enums/repository-entry-type.enum';
import { RepositoryFileUnavailable } from '@snapflow/schemas/service/enums/repository-file-unavailable.enum';
import { GitCheckoutService } from '../../git-provider/services/git-checkout.service';
import type { GitDirectoryEntry } from '../../git-provider/types/git-contents.types';
import { ServicePatchService } from '../../service/services/configuration/service-patch.service';
import { ServiceService } from '../../service/services/service.service';
import { GIT_SOURCE_ERRORS } from '../exceptions/git-source.exception';
import type {
	BrowsedDirectory,
	BrowsedFile,
	RepositoryFile,
} from '../types/repository-browser.types';
import { activeGitSource } from '../utils/git-source.util';
import { GitSourceRegistry } from './git-source-registry.service';
import {
	RepositoryReader,
	type RepositorySnapshot,
} from './repository-reader.service';

const NULL_BYTE = 0;

@Injectable()
export class RepositoryBrowserService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly services: ServiceService,
		private readonly sources: GitSourceRegistry,
		private readonly checkouts: GitCheckoutService,
		private readonly reader: RepositoryReader,
		private readonly patches: ServicePatchService
	) {}

	async directory(
		organizationId: string,
		serviceId: string,
		path: string
	): Promise<BrowsedDirectory> {
		const snapshot = await this.snapshot(organizationId, serviceId);
		const directory = await this.reader.directory(snapshot, path);
		if (!directory) {
			throw GIT_SOURCE_ERRORS.directoryNotFound(path);
		}
		return {
			commit: snapshot.checkout.commit,
			path,
			entries: directory.entries.toSorted(compareEntries),
			truncated: directory.truncated,
		};
	}

	async file(
		organizationId: string,
		serviceId: string,
		path: string,
		contentReadable: boolean
	): Promise<BrowsedFile> {
		const patch = await this.patches.findByPath(
			organizationId,
			serviceId,
			path
		);
		if (!contentReadable) {
			return {
				commit: null,
				path,
				size: null,
				content: null,
				unavailable: RepositoryFileUnavailable.PERMISSION,
				patch,
			};
		}
		const snapshot = await this.snapshot(organizationId, serviceId);
		const file = await this.reader.file(snapshot, path);
		if (!file && !patch) {
			throw GIT_SOURCE_ERRORS.fileNotFound(path);
		}
		return {
			commit: snapshot.checkout.commit,
			path,
			size: file?.size ?? null,
			...fileContent(file),
			patch,
		};
	}

	private async snapshot(
		organizationId: string,
		serviceId: string
	): Promise<RepositorySnapshot> {
		const service = await this.services.findOne(organizationId, serviceId);
		const sourced = await this.sources.find(this.entityManager, service);
		const source = sourced && activeGitSource(sourced);
		if (!source) throw GIT_SOURCE_ERRORS.notBrowsable();
		return {
			service,
			source,
			checkout: await this.checkouts.checkout(organizationId, source),
		};
	}
}

function fileContent(
	file: RepositoryFile | null
): Pick<BrowsedFile, 'content' | 'unavailable'> {
	const unavailable = unavailableReason(file);
	return {
		content: unavailable === null ? (file?.content?.toString() ?? null) : null,
		unavailable,
	};
}

function unavailableReason(
	file: RepositoryFile | null
): RepositoryFileUnavailable | null {
	if (!file) return RepositoryFileUnavailable.MISSING;
	if (file.type !== RepositoryEntryType.FILE) {
		return RepositoryFileUnavailable.NOT_A_FILE;
	}
	if (!file.content) return RepositoryFileUnavailable.TOO_LARGE;
	return isUtf8(file.content) && !file.content.includes(NULL_BYTE)
		? null
		: RepositoryFileUnavailable.BINARY;
}

function compareEntries(
	left: GitDirectoryEntry,
	right: GitDirectoryEntry
): number {
	return (
		Number(right.type === RepositoryEntryType.DIRECTORY) -
			Number(left.type === RepositoryEntryType.DIRECTORY) ||
		left.name.localeCompare(right.name)
	);
}
