/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DatabaseEngine } from '@snapflow/schemas/database/enums/database-engine.enum';
import { ImageReference } from '@snapflow/schemas/registry/values/image-reference.value';

const PATH_SEPARATOR = '/';

const IMAGE_ENGINES: ReadonlyMap<string, DatabaseEngine> = new Map([
	['postgres', DatabaseEngine.POSTGRES],
	['postgresql', DatabaseEngine.POSTGRES],
	['postgis', DatabaseEngine.POSTGRES],
	['pgvector', DatabaseEngine.POSTGRES],
	['pgvecto-rs', DatabaseEngine.POSTGRES],
	['vchord-postgres', DatabaseEngine.POSTGRES],
	['timescaledb', DatabaseEngine.POSTGRES],
	['timescaledb-ha', DatabaseEngine.POSTGRES],
	['mysql', DatabaseEngine.MYSQL],
	['mysql-server', DatabaseEngine.MYSQL],
	['mariadb', DatabaseEngine.MARIADB],
	['mongo', DatabaseEngine.MONGO],
	['mongodb', DatabaseEngine.MONGO],
	['mongodb-community-server', DatabaseEngine.MONGO],
]);

export function imageDatabaseEngine(image: string): DatabaseEngine | null {
	const repository = ImageReference.tryParse(image)
		?.path.split(PATH_SEPARATOR)
		.at(-1);
	return (repository && IMAGE_ENGINES.get(repository)) || null;
}
