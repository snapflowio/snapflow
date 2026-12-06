/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	SECONDS_PER_HOUR,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { UPLOAD_CREDENTIAL_LIFETIME_SECONDS } from './object-storage-credential.constants';

export const OBJECT_CONTENT_TYPE = {
	VOLUME_BACKUP: 'application/vnd.snapflow.volume-backup',
	BUILD_LOG: 'text/plain; charset=utf-8',
} as const;

export const PRESIGNED_URL_LIFETIME_SECONDS = {
	BUILD_CONTEXT: 15 * SECONDS_PER_MINUTE,
	VOLUME_BACKUP: UPLOAD_CREDENTIAL_LIFETIME_SECONDS.VOLUME_BACKUP_PACK,
	BUILD_LOG: 8 * SECONDS_PER_HOUR,
} as const;
