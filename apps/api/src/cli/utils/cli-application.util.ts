/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { RequestContext } from '@mikro-orm/core';
import { MikroORM } from '@mikro-orm/postgresql';
import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { requireRedis } from './require-redis.util';

const CLI_LOG_LEVELS = ['warn', 'error'] as const;

export async function withCliApplication<Result>(
	work: (app: INestApplicationContext) => Promise<Result>
): Promise<Result> {
	await requireRedis();
	const { CliAppModule } = await import('../../app.module');
	const app = await NestFactory.createApplicationContext(CliAppModule, {
		logger: [...CLI_LOG_LEVELS],
	});
	try {
		return await RequestContext.create(app.get(MikroORM).em, () => work(app));
	} finally {
		await app.close();
	}
}
