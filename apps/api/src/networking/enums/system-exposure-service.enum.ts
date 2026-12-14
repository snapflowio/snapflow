/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';

export const SYSTEM_EXPOSURE_SERVICE = {
	TOOLBOX: 'toolbox',
	BUILD_LOGS: 'build_logs',
	TERMINAL: 'terminal',
	DESKTOP: 'desktop',
	SSH: 'ssh',
} as const;
export type SystemExposureService =
	(typeof SYSTEM_EXPOSURE_SERVICE)[keyof typeof SYSTEM_EXPOSURE_SERVICE];

export const systemExposureServiceSchema = contract(
	'SystemExposureService',
	z.enum(SYSTEM_EXPOSURE_SERVICE)
);
