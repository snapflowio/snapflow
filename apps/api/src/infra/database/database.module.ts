/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Migrator } from '@mikro-orm/migrations';
import { MikroOrmModule } from '@mikro-orm/nestjs';
import { MikroORM, PostgreSqlDriver } from '@mikro-orm/postgresql';
import {
	Global,
	type MiddlewareConsumer,
	Module,
	type NestModule,
	RequestMethod,
} from '@nestjs/common';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { TypedConfigModule } from '../../config/typed-config.module';
import { MIGRATIONS } from '../../migrations/migration-list';
import { ENTITY_MAPPING_OPTIONS } from './config/entity-mapping.config';
import { DATABASE_SCHEMA_READY } from './constants/database-schema.constants';
import { REQUEST_CONTEXT_ROUTES } from './constants/query-cancellation.constants';
import { RequestEntityManagerMiddleware } from './middleware/request-entity-manager.middleware';
import { CommittedEventPublisher } from './services/committed-event-publisher.service';
import { StatementBudgetSubscriber } from './subscribers/statement-budget.subscriber';
import { TransactionCommitHooks } from './subscribers/transaction-commit-hooks.subscriber';
import { assertDatabaseSchemaReady } from './utils/database-schema-readiness.util';

@Global()
@Module({
	imports: [
		MikroOrmModule.forRootAsync({
			driver: PostgreSqlDriver,
			imports: [TypedConfigModule],
			inject: [TypedConfigService],
			useFactory: (configService: TypedConfigService) => ({
				registerRequestContext: false,
				autoLoadEntities: true,
				clientUrl: configService.getOrThrow('database.url'),
				debug: configService.get('database.debug'),
				slowQueryThreshold: configService.get(
					'database.slowQueryThresholdMilliseconds'
				),
				discovery: { warnWhenNoEntities: false },
				driverOptions: configService.get('database.driverOptions'),
				extensions: [Migrator],
				...ENTITY_MAPPING_OPTIONS,
				migrations: {
					migrationsList: MIGRATIONS,
					snapshot: false,
				},
				pool: {
					idleTimeoutMillis: configService.get(
						'database.pool.idleTimeoutMillis'
					),
					max: configService.get('database.pool.max'),
					min: configService.get('database.pool.min'),
				},
			}),
		}),
	],
	providers: [
		{
			provide: DATABASE_SCHEMA_READY,
			inject: [MikroORM],
			useFactory: assertDatabaseSchemaReady,
		},
		TransactionCommitHooks,
		StatementBudgetSubscriber,
		CommittedEventPublisher,
	],
	exports: [TransactionCommitHooks, CommittedEventPublisher],
})
export class DatabaseModule implements NestModule {
	configure(consumer: MiddlewareConsumer): void {
		consumer
			.apply(RequestEntityManagerMiddleware)
			.forRoutes({ path: REQUEST_CONTEXT_ROUTES, method: RequestMethod.ALL });
	}
}
