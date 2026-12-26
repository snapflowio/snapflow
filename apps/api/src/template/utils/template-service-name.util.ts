/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Service } from '../../service/entities/service.entity';
import { TEMPLATE_DEPLOY } from '../constants/template.constants';

export async function freeServiceName(
	manager: EntityManager,
	environmentId: string,
	baseName: string
): Promise<string> {
	const services = await manager.find(
		Service,
		{ environmentId },
		{ fields: ['name'] }
	);
	const taken = new Set(services.map(({ name }) => name));
	let name = baseName;
	for (
		let suffix = TEMPLATE_DEPLOY.FIRST_NAME_SUFFIX;
		taken.has(name);
		suffix++
	) {
		name = `${baseName}${TEMPLATE_DEPLOY.NAME_SUFFIX_SEPARATOR}${suffix}`;
	}
	return name;
}
