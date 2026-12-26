/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	positiveIntegerText,
	postgresUrlText,
} from '../utils/environment-schemas.util';
import {
	defineEnvironment,
	environmentVariable,
} from '../utils/environment-variable.util';

export const databaseEnvironment = defineEnvironment(
	{
		title: 'Database',
		description:
			'PostgreSQL; one-off processes (migrations, CLI) use a single connection',
	},
	{
		DATABASE_URL: environmentVariable(postgresUrlText(), {
			description:
				'PostgreSQL connection URL; each deployment has its own database. TLS follows its libpq sslmode and sslrootcert parameters; hosted deployments require sslmode=verify-full.',
			secret: true,
		}),
		DATABASE_POOL_MAX: environmentVariable(positiveIntegerText(), {
			description:
				'Maximum pooled connections of each long-running API or worker process.',
		}),
		DATABASE_POOL_IDLE_TIMEOUT_MS: environmentVariable(positiveIntegerText(), {
			description:
				'Milliseconds an idle pooled connection stays open before it is closed.',
		}),
		DATABASE_CONNECTION_TIMEOUT_MS: environmentVariable(positiveIntegerText(), {
			description:
				'Milliseconds to wait for a new database connection before failing.',
		}),
		DATABASE_IDLE_IN_TRANSACTION_TIMEOUT_MS: environmentVariable(
			positiveIntegerText().prefault('60000'),
			{
				description:
					'Milliseconds an open transaction may wait for its process between statements. The API never holds a transaction open across outbound calls, except the Vault decrypt of the delegated signer and the chain reads of the margin check of a staff refund, so a longer gap means the process stalled or died with the transaction open; Postgres then ends the session and releases its row locks.',
			}
		),
		DATABASE_LOCK_TIMEOUT_MS: environmentVariable(
			positiveIntegerText().prefault('10000'),
			{
				description:
					'Milliseconds a statement waits for a row, table or advisory lock. Lock waits queue behind the holder and every later waiter, so failing them turns a stuck holder into retryable 503s instead of a growing pile of blocked connections.',
			}
		),
		DATABASE_MIGRATION_LOCK_TIMEOUT_MS: environmentVariable(
			positiveIntegerText(),
			{
				description:
					'Milliseconds a migration statement waits for a table lock before the migration fails.',
			}
		),
		DATABASE_MIGRATION_STATEMENT_TIMEOUT_MS: environmentVariable(
			positiveIntegerText(),
			{
				description:
					'Milliseconds a single migration statement may run before the migration fails.',
			}
		),
	}
);
