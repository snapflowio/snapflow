/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

interface ContainerDependencies {
	name: string;
	dependsOn?: readonly { container: string }[];
}

export function hasStartOrder(
	containers: readonly ContainerDependencies[]
): boolean {
	const started = new Set<string>();
	let waiting = containers;
	while (waiting.length > 0) {
		const ready = waiting.filter(
			({ dependsOn = [] }) =>
				!dependsOn.some(({ container }) => !started.has(container))
		);
		if (ready.length === 0) return false;
		for (const { name } of ready) started.add(name);
		waiting = waiting.filter(({ name }) => !started.has(name));
	}
	return true;
}
