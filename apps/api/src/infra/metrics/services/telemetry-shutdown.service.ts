/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { stopTelemetry } from '../../../telemetry';

@Injectable()
export class TelemetryShutdownService implements OnApplicationShutdown {
	onApplicationShutdown(): Promise<void> {
		return stopTelemetry();
	}
}
