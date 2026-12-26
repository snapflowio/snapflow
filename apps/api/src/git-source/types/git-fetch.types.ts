/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { GitRemoteSource } from '../../git-provider/types/git-checkout.types';
import type { GitSourcedService } from '../entities/git-sourced-service.entity';

export interface RemoteRepository
	extends Pick<GitRemoteSource, 'url' | 'sshKeyId'> {
	organizationId: string;
	commit: string;
}

export interface SshArchiveSource extends RemoteRepository {
	sshKeyId: string;
	submodules: GitSourcedService['enableSubmodules'];
	lfs: GitSourcedService['enableLfs'];
}

export interface GitWorkspace {
	directory: string;
	tree: string;
	signal: AbortSignal;
	git(args: readonly string[], directory?: string): Promise<Buffer>;
	ssh(args: readonly string[]): Promise<Buffer>;
}
