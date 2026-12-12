/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Template } from '@snapflow/api-client';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { Debounced } from 'runed';
import { IdempotentSubmission } from '#lib/api/client/api-client.ts';
import { machineLocationsQueryOptions } from '#lib/api/locations.ts';
import {
	deployTemplateMutationOptions,
	type TemplateQuoteKey,
	templateQuoteQueryOptions,
} from '#lib/api/templates.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import { submitMutation } from '#lib/components/form/submit.ts';
import { locationOptions } from '#lib/features/locations/lib/location-format.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import {
	canQuoteTemplate,
	defaultTemplateDeployValues,
	type TemplateDeployValues,
	templateDeploySchema,
	toDeployTemplate,
	toTemplateQuoteRequest,
} from '#lib/features/templates/lib/template-deploy-form.ts';
import {
	type TemplateInputSearch,
	templateInputValues,
} from '#lib/features/templates/lib/template-input-values.ts';
import { templatePublicPortTargets } from '#lib/features/templates/lib/template-public-ports.ts';
import { templateResourceFloors } from '#lib/features/templates/lib/template-resources.ts';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';

const QUOTE_DEBOUNCE_MILLISECONDS = 350;
const NO_PERMISSION_REASON =
	'Deploying needs sandbox, volume and secret write access';

interface TemplateFormConfig {
	template: () => Template;
	defaultValues: () => TemplateDeployValues;
	deploy: (values: TemplateDeployValues) => Promise<void>;
}

function createDeployForm(config: TemplateFormConfig) {
	return createAppForm(() => ({
		defaultValues: config.defaultValues(),
		validationLogic: revalidateLogic(),
		validators: { onDynamic: templateDeploySchema(config.template()) },
		onSubmit: ({ value }) => config.deploy(value),
	}));
}

export type TemplateDeployForm = ReturnType<typeof createDeployForm>;

export class TemplateDeploy {
	readonly form: TemplateDeployForm;
	readonly #template: () => Template;
	readonly #values: { readonly current: TemplateDeployValues };
	readonly #permission = getOrganizationPermission();
	readonly #submission = new IdempotentSubmission();
	readonly #deployMutation = createMutation(() =>
		deployTemplateMutationOptions(this.#submission)
	);
	readonly #locations = createQuery(() => machineLocationsQueryOptions());
	readonly #quoteKey: Debounced<TemplateQuoteKey | null>;
	readonly quote;

	readonly canWrite = $derived(
		this.#permission.can({ sandboxes: ['write'] }) &&
			this.#permission.can({ volumes: ['write'] }) &&
			this.#permission.can({ secrets: ['write'] })
	);
	readonly disabledReason = $derived(
		this.canWrite ? undefined : NO_PERMISSION_REASON
	);
	readonly locationOptions = $derived(
		locationOptions(this.#locations.data?.continents ?? [])
	);
	readonly callerLocation = $derived(this.#locations.data?.caller ?? null);
	readonly floors = $derived.by(() =>
		templateResourceFloors(
			this.#template(),
			templateInputValues(this.#template(), this.values.inputs)
		)
	);
	readonly publicPortTargets = $derived.by(() =>
		templatePublicPortTargets(
			this.#template(),
			templateInputValues(this.#template(), this.values.inputs)
		)
	);
	readonly sandboxQuote = $derived.by(() => ({
		data: this.quote.data?.quote,
		isError: this.quote.isError,
		isPending: this.quote.isPending,
	}));

	constructor(template: () => Template, search: () => TemplateInputSearch) {
		this.#template = template;
		this.form = createDeployForm({
			template,
			defaultValues: () => defaultTemplateDeployValues(template(), search()),
			deploy: this.#deploy,
		});
		this.#values = this.form.useSelector((state) => state.values);
		this.#quoteKey = new Debounced(() => {
			const current = template();
			if (
				!this.canWrite ||
				!current.availability.available ||
				!canQuoteTemplate(current, this.values)
			) {
				return null;
			}
			return {
				templateId: current.id,
				body: toTemplateQuoteRequest(current, this.values),
			};
		}, QUOTE_DEBOUNCE_MILLISECONDS);
		this.quote = createQuery(() =>
			templateQuoteQueryOptions(
				this.#quoteKey.pending ? null : this.#quoteKey.current
			)
		);
	}

	get values(): TemplateDeployValues {
		return this.#values.current;
	}

	get deploying(): boolean {
		return this.#deployMutation.isPending;
	}

	#deploy = async (values: TemplateDeployValues): Promise<void> => {
		const template = this.#template();
		await submitMutation(async () => {
			const deployment = await this.#deployMutation.mutateAsync({
				templateId: template.id,
				body: toDeployTemplate(template, values),
			});
			await goto(
				resolve('/(app)/(dashboard)/deployments/[deploymentId]', {
					deploymentId: deployment.id,
				})
			);
		});
	};
}
