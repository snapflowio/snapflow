/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ARCHIVE_AFTER_STOPPED_DAYS } from '@snapflow/schemas/settings/constants/settings.constants';
import * as z from 'zod';

export const archiveAfterStoppedDays = z
	.int()
	.min(ARCHIVE_AFTER_STOPPED_DAYS.MINIMUM)
	.max(ARCHIVE_AFTER_STOPPED_DAYS.MAXIMUM);
