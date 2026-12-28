/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { GitProviderType } from '@snapflow/schemas/git-provider/enums/git-provider-type.enum';

export type GitOauthProviderType = Exclude<
	GitProviderType,
	GitProviderType.GITHUB
>;

export interface GitRepository {
	id: string;
	name: string;
	owner: string;
	fullName: string;
	url: string;
	defaultBranch: string | null;
}

export interface GitBranch {
	name: string;
}

export interface GitPage<Item> {
	items: Item[];
	nextPage: number | null;
}

export interface GitPageQuery {
	search?: string;
	page: number;
}

export interface GitHttpCredentials {
	username: string;
	password: string;
	expiresAt: Date;
}
