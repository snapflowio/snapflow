/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { LogSourceKind } from '@snapflow/schemas/log/enums/log-source-kind.enum';
import type { LogStream } from '@snapflow/schemas/log/enums/log-stream.enum';
import { LogWriterService } from '../../log/services/log-writer.service';
import type { Deployment } from '../entities/deployment.entity';

@Injectable()
export class DeploymentLogService {
	constructor(private readonly writer: LogWriterService) {}

	append(
		deployment: Pick<Deployment, 'id' | 'organizationId'>,
		lines: readonly string[],
		stream?: LogStream
	): Promise<void> {
		return this.writer.append(
			{
				kind: LogSourceKind.DEPLOYMENT,
				id: deployment.id,
				organizationId: deployment.organizationId,
			},
			lines,
			stream
		);
	}
}
