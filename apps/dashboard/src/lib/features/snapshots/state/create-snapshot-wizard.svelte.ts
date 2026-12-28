/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	CreateSnapshot,
	OrganizationLimits,
	OrganizationUsageOverview,
} from '@snapflow/api-client';
import { revalidateLogic } from '@tanstack/svelte-form';
import { watch } from 'runed';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import { focusFirstInvalidField } from '#lib/components/form/focus-first-invalid-field.ts';
import { submitMutation } from '#lib/components/form/submit.ts';
import {
	CREATE_SNAPSHOT_STEPS,
	type CreateSnapshotValues,
	createDefaultValues,
	createSnapshotSchema,
	toCreateSnapshot,
} from '#lib/features/snapshots/lib/create-snapshot-form.ts';
import {
	ANY_GPU_MODEL,
	gpuModelOptions,
} from '#lib/features/workloads/lib/gpu.ts';

export interface CreateSnapshotWizardOptions {
	limits: OrganizationLimits;
	onCreate: (snapshot: CreateSnapshot) => Promise<void>;
	usage: OrganizationUsageOverview | undefined;
}

interface WizardSubmitMeta {
	advance: boolean;
}

interface SnapshotFormConfig {
	advance: () => void;
	create: (values: CreateSnapshotValues) => Promise<void>;
	defaultValues: () => CreateSnapshotValues;
	focusInvalid: () => void;
	limits: () => OrganizationLimits;
}

const FIRST_STEP = 0;
const LAST_STEP_INDEX = CREATE_SNAPSHOT_STEPS.length - 1;
const DEFAULT_SUBMIT_META: WizardSubmitMeta = { advance: false };

function createSnapshotForm(config: SnapshotFormConfig) {
	return createAppForm(() => ({
		defaultValues: config.defaultValues(),
		onSubmitMeta: DEFAULT_SUBMIT_META,
		validationLogic: revalidateLogic(),
		validators: { onDynamic: createSnapshotSchema(config.limits()) },
		onSubmit: async ({ meta, value }) => {
			if (meta.advance) config.advance();
			else await config.create(value);
		},
		onSubmitInvalid: config.focusInvalid,
	}));
}

export type CreateSnapshotForm = ReturnType<typeof createSnapshotForm>;

export class CreateSnapshotWizard {
	step = $state(FIRST_STEP);
	fieldsElement: HTMLElement | null = $state(null);
	readonly form: CreateSnapshotForm;
	readonly #options: () => CreateSnapshotWizardOptions;
	readonly #values: { readonly current: CreateSnapshotValues };

	readonly #defaultValues = createDefaultValues();
	readonly gpuOptions;
	readonly gpuAvailable;

	constructor(options: () => CreateSnapshotWizardOptions) {
		this.#options = options;
		this.gpuOptions = $derived(
			gpuModelOptions(options().usage?.quotaUsage.allowedGpuTypes)
		);
		this.gpuAvailable = $derived(
			(options().usage?.quotaUsage.totalGpuQuota ?? 0) > 0
		);
		this.form = createSnapshotForm({
			advance: this.#goToNextStep,
			create: this.#create,
			defaultValues: () => this.#defaultValues,
			focusInvalid: () => focusFirstInvalidField(this.fieldsElement),
			limits: () => this.#options().limits,
		});
		this.#values = this.form.useSelector((state) => state.values);
		watch(() => this.gpuAvailable, this.#dropUnavailableGpu);
	}

	get values(): CreateSnapshotValues {
		return this.#values.current;
	}

	get isLastStep(): boolean {
		return this.step >= LAST_STEP_INDEX;
	}

	requestStep = (next: number): void => {
		if (next <= this.step) {
			this.step = Math.max(FIRST_STEP, next);
			return;
		}
		void this.form.handleSubmit({ advance: true });
	};

	complete = (): void => {
		void this.form.handleSubmit({ advance: false });
	};

	#goToNextStep = (): void => {
		this.step = Math.min(this.step + 1, LAST_STEP_INDEX);
	};

	#create = async (values: CreateSnapshotValues): Promise<void> => {
		await submitMutation(() =>
			this.#options().onCreate(toCreateSnapshot(values))
		);
	};

	#dropUnavailableGpu = (available: boolean): void => {
		if (available || !this.form.getFieldValue('gpu')) return;
		this.form.setFieldValue('gpu', false);
		this.form.setFieldValue('gpuType', ANY_GPU_MODEL);
	};
}
