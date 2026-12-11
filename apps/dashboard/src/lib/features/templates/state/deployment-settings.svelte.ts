/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Template, TemplateDeployment } from '@snapflow/api-client';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { SvelteSet } from 'svelte/reactivity';
import {
	deleteTemplateDeploymentMutationOptions,
	rollbackTemplateDeploymentMutationOptions,
	updateTemplateDeploymentMutationOptions,
	upgradeTemplateDeploymentMutationOptions,
} from '#lib/api/templates.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import { submitMutation } from '#lib/components/form/submit.ts';
import {
	type DeploymentSettingsValues,
	defaultDeploymentSettingsValues,
	deploymentSettingsSchema,
	toUpdateTemplateDeployment,
} from '#lib/features/templates/lib/template-deployment-settings.ts';
import {
	requiredTemplateLicences,
	templateLicenceAcceptances,
} from '#lib/features/templates/lib/template-licences.ts';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';

type SettingsConfirm = 'upgrade' | 'rollback' | 'delete';

interface DeploymentSettingsFormConfig {
	template: () => Template;
	deployment: () => TemplateDeployment;
	save: (values: DeploymentSettingsValues) => Promise<void>;
}

function createSettingsForm(config: DeploymentSettingsFormConfig) {
	return createAppForm(() => ({
		defaultValues: defaultDeploymentSettingsValues(
			config.template(),
			config.deployment()
		),
		validationLogic: revalidateLogic(),
		validators: {
			onDynamic: deploymentSettingsSchema(
				config.template(),
				config.deployment()
			),
		},
		onSubmit: ({ value }) => config.save(value),
	}));
}

export type DeploymentSettingsForm = ReturnType<typeof createSettingsForm>;

export class DeploymentSettings {
	readonly form: DeploymentSettingsForm;
	readonly #template: () => Template;
	readonly #deployment: () => TemplateDeployment;
	readonly #update;
	readonly #upgrade;
	readonly #rollback;
	readonly #delete;
	readonly #isDirty: { readonly current: boolean };
	readonly acceptedLicences = new SvelteSet<string>();
	confirming = $state<SettingsConfirm | null>(null);
	deleteData = $state(false);

	readonly requiredLicences = $derived.by(() =>
		requiredTemplateLicences(this.#template())
	);
	readonly licencesAccepted = $derived(
		this.requiredLicences.every((licence) =>
			this.acceptedLicences.has(licence.id)
		)
	);

	constructor(template: () => Template, deployment: () => TemplateDeployment) {
		this.#template = template;
		this.#deployment = deployment;
		const deploymentId = $derived(deployment().id);
		this.#update = createMutation(() =>
			updateTemplateDeploymentMutationOptions(deploymentId)
		);
		this.#upgrade = createMutation(() =>
			upgradeTemplateDeploymentMutationOptions(deploymentId)
		);
		this.#rollback = createMutation(() =>
			rollbackTemplateDeploymentMutationOptions(deploymentId)
		);
		this.#delete = createMutation(() =>
			deleteTemplateDeploymentMutationOptions(deploymentId)
		);
		this.form = createSettingsForm({ template, deployment, save: this.#save });
		this.#isDirty = this.form.useSelector((state) => state.isDirty);
	}

	get dirty(): boolean {
		return this.#isDirty.current;
	}

	get upgrading(): boolean {
		return this.#upgrade.isPending;
	}

	get rollingBack(): boolean {
		return this.#rollback.isPending;
	}

	get deleting(): boolean {
		return this.#delete.isPending;
	}

	discard = (): void => {
		this.form.reset(
			defaultDeploymentSettingsValues(this.#template(), this.#deployment())
		);
	};

	confirm = (action: SettingsConfirm): void => {
		this.acceptedLicences.clear();
		this.deleteData = false;
		this.confirming = action;
	};

	cancelConfirm = (): void => {
		this.confirming = null;
	};

	confirmOpenChange = (open: boolean): void => {
		if (!open) this.cancelConfirm();
	};

	setLicenceAccepted = (licenceId: string, accepted: boolean): void => {
		if (accepted) this.acceptedLicences.add(licenceId);
		else this.acceptedLicences.delete(licenceId);
	};

	upgrade = (): void => {
		const deployment = this.#deployment();
		this.#upgrade.mutate(
			{
				versionKey: deployment.deployableVersionKey ?? undefined,
				acceptLicences: templateLicenceAcceptances(this.#template()),
			},
			{ onSuccess: this.cancelConfirm }
		);
	};

	rollback = (): void => {
		this.#rollback.mutate(undefined, { onSuccess: this.cancelConfirm });
	};

	remove = (): void => {
		this.#delete.mutate(
			{ deleteData: this.deleteData },
			{
				onSuccess: () => {
					this.cancelConfirm();
					void goto(resolve('/(app)/(dashboard)/deployments'));
				},
			}
		);
	};

	#save = async (values: DeploymentSettingsValues): Promise<void> => {
		const body = toUpdateTemplateDeployment(
			this.#template(),
			this.#deployment(),
			values
		);
		if (!body) return;
		await submitMutation(async () => {
			const updated = await this.#update.mutateAsync(body);
			this.form.reset(
				defaultDeploymentSettingsValues(this.#template(), updated)
			);
		});
	};
}
