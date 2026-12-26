/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { COMPOSE_ERRORS } from '../exceptions/compose.exception';

export class ComposeReport {
	private readonly problems = new Set<string>();
	private readonly notes = new Set<string>();

	problem(message: string): void {
		this.problems.add(message);
	}

	warn(message: string): void {
		this.notes.add(message);
	}

	get warnings(): readonly string[] {
		return [...this.notes];
	}

	assertValid(): void {
		if (this.problems.size > 0) {
			throw COMPOSE_ERRORS.fileInvalid([...this.problems]);
		}
	}
}
