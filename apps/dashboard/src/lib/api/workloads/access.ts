/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ProtectedAccessGrant } from '@snapflow/api-client';
import {
	MILLISECONDS_PER_MINUTE,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { fetchWithTimeout } from '#lib/api/client/api-client.ts';
import { SnapflowError } from '#lib/api/errors/snapflow-error.ts';

const ACCESS_SESSION_DURATION_MINUTES = 60;
const REDEEMED_GRANT_RESPONSE_TYPE: ResponseType = 'opaqueredirect';
const DATE_HEADER = 'date';

export const ACCESS_SESSION_DURATION_SECONDS =
	ACCESS_SESSION_DURATION_MINUTES * SECONDS_PER_MINUTE;

const ACCESS_SESSION_DURATION_MILLISECONDS =
	ACCESS_SESSION_DURATION_MINUTES * MILLISECONDS_PER_MINUTE;

export interface WorkloadAccess {
	url: string;
	sessionLifetimeMilliseconds: number;
}

export function workloadAccess(
	grant: ProtectedAccessGrant,
	response: Response
): WorkloadAccess {
	const serverNow = Date.parse(response.headers.get(DATE_HEADER) ?? '');
	const lifetime = Date.parse(grant.sessionExpiresAt) - serverNow;
	return {
		url: grant.url,
		sessionLifetimeMilliseconds: Number.isFinite(lifetime)
			? Math.min(lifetime, ACCESS_SESSION_DURATION_MILLISECONDS)
			: ACCESS_SESSION_DURATION_MILLISECONDS,
	};
}

export async function redeemWorkloadAccess(accessUrl: string): Promise<string> {
	const sessionUrl = new URL(accessUrl);
	const response = await fetchWithTimeout(accessUrl, {
		credentials: 'include',
		redirect: 'manual',
	}).catch((error: unknown) => {
		throw edgeUnreachableError(sessionUrl, error);
	});
	if (response.type !== REDEEMED_GRANT_RESPONSE_TYPE) {
		throw new SnapflowError('The access session could not be opened.', {
			retryable: true,
			status: response.status,
		});
	}
	sessionUrl.search = '';
	return sessionUrl.toString();
}

export async function openWorkloadSession({
	url,
	sessionLifetimeMilliseconds,
}: WorkloadAccess): Promise<WorkloadAccess> {
	return {
		url: await redeemWorkloadAccess(url),
		sessionLifetimeMilliseconds,
	};
}

function edgeUnreachableError(url: URL, error: unknown): unknown {
	if (!(error instanceof TypeError)) return error;
	return new SnapflowError(
		`Your browser could not reach ${url.host}. Check that the edge is running and that this browser trusts its TLS certificate.`,
		{ cause: error, retryable: true }
	);
}
