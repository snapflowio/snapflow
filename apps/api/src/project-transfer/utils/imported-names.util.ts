/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	newAppNames,
	textRenaming,
} from '../../service/utils/naming/app-name-renaming.util';
import {
	type ImportedProject,
	projectBundleSchema,
} from '../dto/project-bundle.dto';

export function withNewNames(
	bundle: ImportedProject,
	generateHost: (appName: string) => string
): ImportedProject {
	const services = bundle.environments.flatMap(
		(environment) => environment.services
	);
	const appNames = newAppNames(services.map(({ appName }) => appName));
	const names = new Map(appNames);
	for (const { appName, resources } of services) {
		for (const { route, generated } of resources.domains) {
			if (generated) {
				names.set(route.host, generateHost(appNames.get(appName) ?? appName));
			}
		}
	}
	return projectBundleSchema.parse(textRenaming(names)(bundle));
}
