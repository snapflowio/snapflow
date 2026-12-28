/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createQuery } from '@tanstack/svelte-query';
import {
	type ServiceReplicaReference,
	serviceContainersQueryOptions,
} from '#lib/api/services/runtime.ts';
import {
	containerNames,
	replicaNumber,
	serviceContainerSearchSchema,
} from '#lib/features/services/lib/containers/service-container.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';

interface ReplicaOption {
	value: string;
	label: string;
}

export class ServiceReplicas {
	readonly #params = new SearchParams(serviceContainerSearchSchema);
	readonly query;
	#chosen = $state<string | null>(null);

	readonly options: readonly ReplicaOption[] = $derived.by(() =>
		[
			...new Map(
				(this.query.data?.containers ?? []).map(
					({ workloadId, replicaIndex }) => [workloadId, replicaIndex] as const
				)
			),
		]
			.sort(([, left], [, right]) => left - right)
			.map(([value, index]) => ({
				value,
				label: `Replica ${replicaNumber(index)}`,
			}))
	);
	readonly selected: string | null = $derived.by(() => {
		const option =
			this.options.find(({ value }) => value === this.#chosen) ??
			this.options[0];
		return option?.value ?? null;
	});
	readonly containerOptions: readonly ReplicaOption[] = $derived.by(() =>
		containerNames(
			(this.query.data?.containers ?? []).filter(
				({ workloadId }) => workloadId === this.selected
			)
		).map((name) => ({ value: name, label: name }))
	);
	readonly container: string | null = $derived.by(() => {
		if (this.containerOptions.length <= 1) return null;
		const option =
			this.containerOptions.find(
				({ value }) => value === this.#params.current.container
			) ?? this.containerOptions[0];
		return option?.value ?? null;
	});
	readonly reference: ServiceReplicaReference | null;

	constructor(serviceId: () => string) {
		this.query = createQuery(() => serviceContainersQueryOptions(serviceId()));
		this.reference = $derived(
			this.selected === null
				? null
				: {
						serviceId: serviceId(),
						workloadId: this.selected,
						container: this.container,
					}
		);
	}

	select = (workloadId: string): void => {
		this.#chosen = workloadId;
	};

	selectContainer = (container: string): void => {
		void this.#params.update({ container });
	};
}
