/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import {
	type ExecuteResponse,
	executeCommand,
	type Options,
	uploadFile,
} from '@snapflow/toolbox-api-client';
import { ApiKey } from '../../../auth/entities/api-key.entity';
import {
	apiKeyCreator,
	storedApiKeyPermissions,
} from '../../../auth/utils/api-key-metadata.util';
import { AUTH_CREDENTIAL_TYPES } from '../../../common/types/organization-auth-context.types';
import {
	type HumanPrincipal,
	PLATFORM_PRINCIPAL_TYPE,
} from '../../../common/types/platform-principal.types';
import { withScopedAbortSignal } from '../../../common/utils/concurrency/abort-scope.util';
import { SYSTEM_EXPOSURE_SERVICE } from '../../../networking/enums/system-exposure-service.enum';
import { ProtectedAccessGrantService } from '../../../networking/services/protected-access/protected-access-grant.service';
import { SystemExposureLeaseService } from '../../../networking/services/system-exposure/system-exposure-lease.service';
import { SANDBOX_WRITE_PERMISSION } from '../../../networking/utils/exposure/system-exposure-access-policy.util';
import type { AccessRequester } from '../../../networking/utils/protected-access-session.util';
import { User } from '../../../user/entities/user.entity';
import { isBanActive } from '../../../user/utils/user-ban.util';
import { SPOT_CHECK } from '../../constants/spot-check.constants';
import type { ToolboxCommand } from '../../types/spot-check.types';

const EDGE_ACCESS_COOKIE_PATTERN =
	/^__Host-Snapflow-Access-v1-[a-f0-9]{16}=[^;]+$/;
const COOKIE_ATTRIBUTE_SEPARATOR = ';';
const COOKIE_HEADER = 'Cookie';
const MANUAL_REDIRECT = 'manual';

function commandSignal(): AbortSignal {
	return AbortSignal.timeout(
		(SPOT_CHECK.COMMAND_TIMEOUT_SECONDS +
			SPOT_CHECK.COMMAND_DEADLINE_MARGIN_SECONDS) *
			MILLISECONDS_PER_SECOND
	);
}

function toolboxSessionSignal(): AbortSignal {
	return withScopedAbortSignal(
		AbortSignal.timeout(
			SPOT_CHECK.TOOLBOX_SESSION_SECONDS * MILLISECONDS_PER_SECOND
		)
	);
}

type ToolboxConnection = Required<Pick<Options, 'baseUrl' | 'headers'>>;

export interface SpotCheckCredential {
	requester: AccessRequester;
	principal: HumanPrincipal;
}

@Injectable()
export class SpotCheckToolboxService {
	constructor(
		private readonly exposures: SystemExposureLeaseService,
		private readonly grants: ProtectedAccessGrantService
	) {}

	async credential(
		manager: EntityManager,
		organizationId: string,
		now: Date
	): Promise<SpotCheckCredential | null> {
		const keys = await manager.find(
			ApiKey,
			{
				referenceId: organizationId,
				enabled: true,
				$or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
			},
			{ orderBy: { createdAt: 'ASC' } }
		);
		for (const key of keys) {
			const userId = apiKeyCreator(key.metadata);
			const permissions = storedApiKeyPermissions(key.permissions);
			if (
				!userId ||
				!permissions[SANDBOX_WRITE_PERMISSION.resource]?.includes(
					SANDBOX_WRITE_PERMISSION.action
				)
			) {
				continue;
			}
			const user = await manager.findOne(User, { id: userId });
			if (!user || isBanActive(user, now)) continue;
			return {
				requester: {
					organizationId,
					userId,
					credential: { type: AUTH_CREDENTIAL_TYPES.API_KEY, id: key.id },
				},
				principal: {
					type: PLATFORM_PRINCIPAL_TYPE.HUMAN,
					id: user.id,
					email: user.email,
					displayName: user.name,
					systemRole: user.role,
				},
			};
		}
		return null;
	}

	async execute(
		workloadId: string,
		credential: SpotCheckCredential,
		{ command, envs }: ToolboxCommand
	): Promise<ExecuteResponse> {
		const session = toolboxSessionSignal();
		const { data } = await executeCommand({
			...(await this.connect(workloadId, credential, session)),
			body: { command, envs, timeout: SPOT_CHECK.COMMAND_TIMEOUT_SECONDS },
			signal: AbortSignal.any([session, commandSignal()]),
			throwOnError: true,
		});
		if (data.timedOut) throw new Error('The toolbox command timed out');
		return data;
	}

	async upload(
		workloadId: string,
		credential: SpotCheckCredential,
		path: string,
		file: Blob
	): Promise<void> {
		const session = toolboxSessionSignal();
		await uploadFile({
			...(await this.connect(workloadId, credential, session)),
			query: { path },
			body: { file },
			signal: session,
			throwOnError: true,
		});
	}

	private async connect(
		workloadId: string,
		{ requester }: SpotCheckCredential,
		session: AbortSignal
	): Promise<ToolboxConnection> {
		const exposure = await this.exposures.request(
			requester.organizationId,
			workloadId,
			SYSTEM_EXPOSURE_SERVICE.TOOLBOX,
			SPOT_CHECK.TOOLBOX_SESSION_SECONDS
		);
		const grant = await this.grants.issueWhenActive(
			requester,
			workloadId,
			exposure.id,
			{ sessionLifetimeSeconds: SPOT_CHECK.TOOLBOX_SESSION_SECONDS }
		);
		return {
			baseUrl: new URL(grant.url).origin,
			headers: { [COOKIE_HEADER]: await this.redeem(grant.url, session) },
		};
	}

	private async redeem(url: string, session: AbortSignal): Promise<string> {
		const response = await fetch(url, {
			redirect: MANUAL_REDIRECT,
			signal: session,
		});
		await response.body?.cancel();
		const cookie = response.headers
			.getSetCookie()
			.map((value) => value.split(COOKIE_ATTRIBUTE_SEPARATOR, 1)[0])
			.find((value) => EDGE_ACCESS_COOKIE_PATTERN.test(value));
		if (!cookie) {
			throw new Error('The edge did not establish a toolbox access session');
		}
		return cookie;
	}
}
