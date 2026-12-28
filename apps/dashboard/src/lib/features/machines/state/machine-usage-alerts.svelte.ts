/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	machineThresholdsQueryOptions,
	setMachineThresholdsMutationOptions,
} from '#lib/api/machines/machines.ts';
import {
	toMachineThresholds,
	USAGE_ALERT_FIELDS,
	type UsageAlertField,
	type UsageAlertsDraft,
	usageAlertErrors,
	usageAlertsDraft,
} from '#lib/features/machines/lib/detail/usage-alerts.ts';
import { getMachineDetail } from '#lib/features/machines/state/machine-detail.svelte.ts';

export class MachineUsageAlertsEditor {
	readonly #detail = getMachineDetail();
	readonly query = createQuery(() =>
		machineThresholdsQueryOptions(this.#detail.machine.id)
	);
	readonly #save = createMutation(() =>
		setMachineThresholdsMutationOptions(this.#detail.machine.id)
	);
	#edits = $state<Partial<UsageAlertsDraft>>({});

	readonly saving = $derived(this.#save.isPending);
	readonly #saved = $derived(
		this.query.data ? usageAlertsDraft(this.query.data) : null
	);
	readonly draft: UsageAlertsDraft | null = $derived(
		this.#saved ? { ...this.#saved, ...this.#edits } : null
	);
	readonly dirty = $derived(
		USAGE_ALERT_FIELDS.some(
			({ key }) => this.draft?.[key] !== this.#saved?.[key]
		)
	);
	readonly errors = $derived(this.draft ? usageAlertErrors(this.draft) : {});
	readonly valid = $derived(Object.keys(this.errors).length === 0);

	edit = (key: UsageAlertField, value: string): void => {
		this.#edits = { ...this.#edits, [key]: value };
	};

	discard = (): void => {
		this.#edits = {};
	};

	save = (): void => {
		if (!(this.draft && this.dirty && this.valid) || this.saving) return;
		this.#save.mutate(toMachineThresholds(this.draft), {
			onSuccess: this.discard,
		});
	};
}
