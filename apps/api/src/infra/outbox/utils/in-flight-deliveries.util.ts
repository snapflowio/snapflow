/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export class InFlightDeliveries {
	private readonly active = new Set<Promise<void>>();

	constructor(private readonly limit: number) {}

	get capacity(): number {
		return this.limit - this.active.size;
	}

	track(delivery: Promise<void>): void {
		this.active.add(delivery);
		void delivery.finally(() => this.active.delete(delivery));
	}

	async drain(): Promise<void> {
		await Promise.all(this.active);
	}
}
