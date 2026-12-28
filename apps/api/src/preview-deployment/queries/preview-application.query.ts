/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { GitProviderType } from '@snapflow/schemas/git-provider/enums/git-provider-type.enum';
import { PROVIDER_COLUMNS } from '../../git-source/constants/git-source.constants';

interface ProviderRepository {
	providerType: GitProviderType;
	providerId: string;
	owner: string;
	name: string;
}

interface PullRequestTarget extends ProviderRepository {
	branch: string;
	serviceId: string | null;
}

interface PreviewedPullRequest extends ProviderRepository {
	pullRequestId: string;
}

function repositoryApplicationIdsSql(type: GitProviderType): string {
	const columns = PROVIDER_COLUMNS[type];
	return `SELECT a."serviceId" AS id
	FROM application a
	WHERE a."${columns.providerId}" = ?
	  AND a."sourceType" = ?
	  AND lower(a."${columns.owner}") = lower(?)
	  AND lower(a."${columns.repository}") = lower(?)`;
}

function previewApplicationIdsSql(type: GitProviderType): string {
	return `${repositoryApplicationIdsSql(type)}
	  AND a."isPreviewDeploymentsActive"
	  AND a."${PROVIDER_COLUMNS[type].branch}" = ?
	  AND (?::uuid IS NULL OR a."serviceId" = ?::uuid)
	ORDER BY a."serviceId"`;
}

export async function previewApplicationIds(
	manager: EntityManager,
	{
		providerType,
		providerId,
		owner,
		name,
		branch,
		serviceId,
	}: PullRequestTarget
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(
		previewApplicationIdsSql(providerType),
		[providerId, providerType, owner, name, branch, serviceId, serviceId]
	);
	return rows.map(({ id }) => id);
}

export async function pullRequestPreviewIds(
	manager: EntityManager,
	{ providerType, providerId, owner, name, pullRequestId }: PreviewedPullRequest
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(
		`SELECT preview.id
		FROM preview_deployment preview
		WHERE preview."pullRequestId" = ? AND preview."gitProviderId" = ?
		UNION
		SELECT preview.id
		FROM (${repositoryApplicationIdsSql(providerType)}) current
		JOIN preview_deployment preview ON preview."serviceId" = current.id
		WHERE preview."pullRequestId" = ?`,
		[
			pullRequestId,
			providerId,
			providerId,
			providerType,
			owner,
			name,
			pullRequestId,
		]
	);
	return rows.map(({ id }) => id);
}
