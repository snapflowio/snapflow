/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MINUTES_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import { ARCHIVE_AFTER_STOPPED_DAYS } from '@snapflow/schemas/settings/constants/settings.constants';

export const SANDBOX_OS_USER_EXAMPLE = 'snapflow';
export const SANDBOX_OS_USER_DESCRIPTION =
	'OS user that runs the entrypoint, toolbox commands, sessions, terminals, SSH, the desktop and files created through the toolbox';
export const CREATE_SANDBOX_OS_USER_DESCRIPTION = `${SANDBOX_OS_USER_DESCRIPTION}. Defaults to the image USER, or root when the image sets none`;
export const SANDBOX_IMAGE_OS_USER_DESCRIPTION = `${SANDBOX_OS_USER_DESCRIPTION}. Unset when the sandbox runs as the image USER, or root when the image sets none`;

export const MAXIMUM_ARCHIVE_INTERVAL_MINUTES =
	ARCHIVE_AFTER_STOPPED_DAYS.MAXIMUM * MINUTES_PER_DAY;
export const DEFAULT_SANDBOX_DELETE_INTERVAL_MINUTES = -1;
export const EXAMPLE_SANDBOX_ARCHIVE_INTERVAL_MINUTES = 7 * 24 * 60;
export const EXAMPLE_SANDBOX_AUTO_INTERVAL_MINUTES = 30;
export const SOFT_DELETED_SANDBOX_NAME_PREFIX = 'DESTROYED_';

export const RESERVED_LABEL_PREFIX = 'snapflow.io/';

export const SANDBOX_LABEL_LIMITS = {
	maxEntries: 64,
	maxKeyLength: 256,
	keyPattern: /^[^\p{Cc}]+$/u,
	maxValueLength: 1_024,
} as const;

export const SANDBOX_ENVIRONMENT_FOREIGN_KEY = 'FK_sandbox_environment';
