/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LIBSQL_PORTS } from '@snapflow/schemas/database/constants/database-engine.constants';
import { SqldNode } from '@snapflow/schemas/database/enums/sqld-node.enum';
import type { DatabaseEngineDefinition } from '../types/database-engine.types';
import { connectionUrl } from '../utils/connection-url.util';

const SERVER_BINARY = '/bin/sqld';
const NAMESPACES_ARGUMENT = '--enable-namespaces';
const HEALTH_PATH = '/health';
const HEALTHY_STATUS = 200;
const CREDENTIAL_ENCODING = 'base64';

const listenOn = (port: number) => `0.0.0.0:${port}`;

export const LIBSQL_ENGINE: DatabaseEngineDefinition = {
	dataPath: '/var/lib/sqld',
	dataPathVariable: null,
	versionVariable: null,
	healthCheck: {
		probe: {
			kind: 'http',
			port: LIBSQL_PORTS.HTTP,
			path: HEALTH_PATH,
			expectStatus: HEALTHY_STATUS,
		},
		intervalSeconds: 15,
		timeoutSeconds: 5,
		retries: 5,
		startIntervalSeconds: 2,
	},
	stopGracePeriodSeconds: 30,
	tls: null,
	runtime: (
		{ databaseUser, sqldNode, sqldPrimaryUrl, enableNamespaces },
		{ password }
	) => ({
		arguments: [
			SERVER_BINARY,
			...(enableNamespaces ? [NAMESPACES_ARGUMENT] : []),
		],
		env: {
			SQLD_NODE: sqldNode ?? SqldNode.PRIMARY,
			SQLD_HTTP_LISTEN_ADDR: listenOn(LIBSQL_PORTS.HTTP),
			SQLD_HTTP_AUTH: `basic:${Buffer.from(`${databaseUser}:${password}`).toString(CREDENTIAL_ENCODING)}`,
			SQLD_ADMIN_LISTEN_ADDR: listenOn(LIBSQL_PORTS.ADMIN),
			LIBSQL_ADMIN_AUTH_KEY: password,
			...(sqldNode === SqldNode.REPLICA
				? { SQLD_PRIMARY_URL: sqldPrimaryUrl ?? '' }
				: { SQLD_GRPC_LISTEN_ADDR: listenOn(LIBSQL_PORTS.GRPC) }),
		},
	}),
	connectionUrl: ({ databaseUser }, { password }, endpoint) =>
		connectionUrl({ scheme: 'http', user: databaseUser, password, endpoint }),
	upgradeBlocker: () => null,
	changePassword: null,
};
