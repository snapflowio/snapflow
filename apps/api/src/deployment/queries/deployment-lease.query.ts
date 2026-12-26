/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { DEPLOYMENT_LEASE_SECONDS } from '../constants/deployment.constants';

const RENEW_DEPLOYMENT_LEASE_SQL = `UPDATE deployment
	SET "leaseExpiresAt" = transaction_timestamp() + make_interval(secs => ?)
	WHERE id = ? AND "leaseOwner" = ? AND status = ?
	RETURNING id`;

const RELEASE_DEPLOYMENT_LEASE_SQL = `UPDATE deployment
	SET "leaseExpiresAt" = transaction_timestamp(), attempts = attempts - 1
	WHERE id = ? AND "leaseOwner" = ? AND status = ?
	RETURNING id`;

const LAPSED_DEPLOYMENT_SQL = `SELECT d.id
	FROM deployment d
	WHERE d.status = ?
	  AND d."leaseExpiresAt" <= transaction_timestamp()
	  AND d.id <> all(array[?]::uuid[])
	ORDER BY d."leaseExpiresAt" ASC
	LIMIT 1
	FOR UPDATE OF d SKIP LOCKED`;

export async function renewDeploymentLease(
	manager: EntityManager,
	deploymentId: string,
	leaseOwner: string
): Promise<boolean> {
	const rows = await manager.execute<{ id: string }[]>(
		RENEW_DEPLOYMENT_LEASE_SQL,
		[
			DEPLOYMENT_LEASE_SECONDS,
			deploymentId,
			leaseOwner,
			DeploymentStatus.RUNNING,
		]
	);
	return rows.length > 0;
}

export async function releaseDeploymentLease(
	manager: EntityManager,
	deploymentId: string,
	leaseOwner: string
): Promise<boolean> {
	const rows = await manager.execute<{ id: string }[]>(
		RELEASE_DEPLOYMENT_LEASE_SQL,
		[deploymentId, leaseOwner, DeploymentStatus.RUNNING]
	);
	return rows.length > 0;
}

export async function lapsedDeploymentId(
	manager: EntityManager,
	excludedIds: readonly string[]
): Promise<string | null> {
	const rows = await manager.execute<{ id: string }[]>(LAPSED_DEPLOYMENT_SQL, [
		DeploymentStatus.RUNNING,
		[...excludedIds],
	]);
	return rows[0]?.id ?? null;
}
