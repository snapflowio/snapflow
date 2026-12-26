/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createHash } from 'node:crypto';
import type { ThrottlerGetTrackerFunction } from '@nestjs/throttler';

const TRACKER_DIGEST_ALGORITHM = 'sha256';
const TRACKER_DIGEST_ENCODING = 'base64url';

export const deployWebhookTracker: ThrottlerGetTrackerFunction = ({ params }) =>
	createHash(TRACKER_DIGEST_ALGORITHM)
		.update(String(params.refreshToken))
		.digest(TRACKER_DIGEST_ENCODING);
