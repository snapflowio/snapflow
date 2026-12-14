/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EXPOSURE_BACKEND_STATE } from '../enums/exposure-backend-state.enum';
import {
	SYSTEM_EXPOSURE_SERVICE,
	type SystemExposureService,
} from '../enums/system-exposure-service.enum';

export const EXPOSURE_TARGET_HOST = {
	RUNTIME: 'runtime',
	MACHINE_BUILD_LOGS: 'machine-build-logs',
	MACHINE_SSH_GATEWAY: 'machine-ssh-gateway',
} as const;
export type ExposureTargetHost =
	(typeof EXPOSURE_TARGET_HOST)[keyof typeof EXPOSURE_TARGET_HOST];

export const ACTIVE_BACKEND_STATES = [
	EXPOSURE_BACKEND_STATE.PENDING,
	EXPOSURE_BACKEND_STATE.ACTIVE,
	EXPOSURE_BACKEND_STATE.DRAINING,
] as const;

export const SYSTEM_EXPOSURE_TARGET_PORT = {
	[SYSTEM_EXPOSURE_SERVICE.TOOLBOX]: 2_280,
	[SYSTEM_EXPOSURE_SERVICE.BUILD_LOGS]: 2_280,
	[SYSTEM_EXPOSURE_SERVICE.TERMINAL]: 22_222,
	[SYSTEM_EXPOSURE_SERVICE.DESKTOP]: 6_080,
	[SYSTEM_EXPOSURE_SERVICE.SSH]: 2_220,
} as const satisfies Record<SystemExposureService, number>;

export const SYSTEM_EXPOSURE_HOSTNAME_LABEL = {
	[SYSTEM_EXPOSURE_SERVICE.TOOLBOX]: 'toolbox',
	[SYSTEM_EXPOSURE_SERVICE.BUILD_LOGS]: 'build-logs',
	[SYSTEM_EXPOSURE_SERVICE.TERMINAL]: 'terminal',
	[SYSTEM_EXPOSURE_SERVICE.DESKTOP]: 'desktop',
	[SYSTEM_EXPOSURE_SERVICE.SSH]: 'ssh',
} as const satisfies Record<SystemExposureService, string>;

export const RESERVED_RUNTIME_TARGET_PORTS = [
	SYSTEM_EXPOSURE_TARGET_PORT[SYSTEM_EXPOSURE_SERVICE.TOOLBOX],
	SYSTEM_EXPOSURE_TARGET_PORT[SYSTEM_EXPOSURE_SERVICE.TERMINAL],
	SYSTEM_EXPOSURE_TARGET_PORT[SYSTEM_EXPOSURE_SERVICE.DESKTOP],
] as const;

export const SYSTEM_EXPOSURE_LEASE = {
	defaultDurationSeconds: 5 * 60,
	minimumDurationSeconds: 60,
	maximumDurationSeconds: 8 * 60 * 60,
	expirationBatchSize: 100,
} as const;

export const PREVIEW_EXPOSURE = {
	namePrefix: 'preview',
	path: '/',
} as const;

export const EXPOSURE_NAME_PATTERN = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

export const HTTP_EXPOSURE_PATH_PATTERN =
	// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are precisely what route policy validation rejects.
	/^\/(?!\/)(?!.*[\\?#%\u0000-\u001f\u007f]).*$/;

export const EXPOSURE_CUTOVER = {
	rollbackFailureReason: 'Edge cutover was rolled back by an administrator',
	maximumListSize: 100,
} as const;
