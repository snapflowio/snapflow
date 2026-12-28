/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ServiceChange } from '@snapflow/api-client';
import type { ServiceDetail } from './service-detail.svelte.ts';

export class ServiceChanges {
	readonly #detail: () => ServiceDetail;

	readonly items: readonly ServiceChange[] = $derived.by(
		() => this.#detail().changesQuery.data?.changes ?? []
	);
	readonly visible = $derived.by(
		() => this.items.length > 0 && !this.#detail().deploying
	);
	readonly needsDeploy = $derived.by(
		() =>
			this.#detail().stopped ||
			this.items.some(({ requiresDeploy }) => requiresDeploy)
	);
	readonly pending = $derived.by(() =>
		this.needsDeploy
			? this.#detail().deploy.isPending
			: this.#detail().reload.isPending
	);

	constructor(detail: () => ServiceDetail) {
		this.#detail = detail;
	}

	apply = (): void => {
		if (this.needsDeploy) this.#detail().startDeployment();
		else this.#detail().reload.mutate(this.#detail().serviceId);
	};
}
