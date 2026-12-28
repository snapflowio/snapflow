/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import {
	GitRemoteProtocol,
	parseGitRemote,
} from '@snapflow/schemas/git-provider/utils/git-remote.util';
import { basicAuthorization } from '../../common/utils/oci-registry-auth.util';
import {
	GIT_REFERENCES,
	GIT_REQUEST,
} from '../constants/git-provider.constants';
import { GIT_PROVIDER_ERRORS } from '../exceptions/git-provider.exception';
import { GitResponseError } from '../exceptions/git-response.exception';
import type { GitHttpCredentials } from '../types/git-provider.types';
import { parseReferences } from '../utils/git-references.util';
import { GitHttpService } from './git-http.service';
import { GitSshService } from './git-ssh.service';

interface GitListing {
	references: Map<string, string>;
	sshKeyId: string | null;
}

const TRAILING_SLASHES = /\/+$/;

@Injectable()
export class GitReferenceService {
	constructor(
		private readonly http: GitHttpService,
		private readonly ssh: GitSshService
	) {}

	async listRemote(
		organizationId: string,
		address: string,
		sshKeyId: string | null
	): Promise<GitListing> {
		const remote = parseGitRemote(address);
		if (!remote) throw GIT_PROVIDER_ERRORS.repositoryNotFound();
		if (remote.protocol === GitRemoteProtocol.HTTP) {
			return {
				references: await this.listHttp(remote.url, null),
				sshKeyId: null,
			};
		}
		if (!sshKeyId) throw GIT_PROVIDER_ERRORS.sshKeyRequired();
		return {
			references: await this.http.use(remote.host, () =>
				this.ssh.list(organizationId, sshKeyId, remote)
			),
			sshKeyId,
		};
	}

	listHttp(
		address: string,
		credentials: GitHttpCredentials | null
	): Promise<Map<string, string>> {
		const url = new URL(`${address.replace(TRAILING_SLASHES, '')}/info/refs`);
		url.searchParams.set('service', GIT_REFERENCES.SERVICE);
		return this.http.use(url.host, async () => {
			const response = await this.http.fetchReferences(url, {
				headers: {
					'user-agent': GIT_REQUEST.USER_AGENT,
					...(credentials && {
						authorization: basicAuthorization(credentials),
					}),
				},
			});
			if (!response.ok) throw new GitResponseError(response);
			if (
				response.headers.get('content-type') !== GIT_REFERENCES.CONTENT_TYPE
			) {
				throw GIT_PROVIDER_ERRORS.repositoryNotFound();
			}
			return parseReferences(Buffer.from(await response.arrayBuffer()));
		});
	}
}
