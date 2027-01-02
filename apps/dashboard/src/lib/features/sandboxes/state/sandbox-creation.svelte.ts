/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	ApiErrorCode,
	CpuClass,
	type CreateSandbox,
	GuestCapability,
	type OrganizationLimits,
	type OrganizationUsageOverview,
	type PlacementAlternative,
	PlacementKind,
	type Quote,
	type QuoteRequest,
	type Snapshot,
	SnapshotState,
	VolumeState,
} from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { Debounced } from 'runed';
import { tick } from 'svelte';
import { IdempotentSubmission } from '#lib/api/client/api-client.ts';
import { environmentQueryOptions } from '#lib/api/environments.ts';
import type { ApiFieldErrors } from '#lib/api/errors/api-field-errors.ts';
import { listingQueryOptions } from '#lib/api/listings.ts';
import { projectQueryOptions } from '#lib/api/projects.ts';
import { createSandboxMutationOptions } from '#lib/api/sandboxes/sandbox-lifecycle.ts';
import { sandboxQuoteQueryOptions } from '#lib/api/sandboxes/sandboxes.ts';
import { allSecretsQueryOptions } from '#lib/api/secrets.ts';
import { allVolumesQueryOptions } from '#lib/api/volumes.ts';
import {
	type EnvReferenceSources,
	EnvScope,
} from '#lib/components/env-editor/env-completion.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import { focusFirstInvalidField } from '#lib/components/form/focus-first-invalid-field.ts';
import {
	keepServerErrorsOnBlur,
	setServerFieldErrors,
	submitMutation,
} from '#lib/components/form/submit.ts';
import { StepDirection } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import {
	type CreateSandboxFieldCorrections,
	fieldCorrectionsFor,
	gpuAvailableFor,
	gpuOptionsFor,
	sandboxUsesGpu,
	snapshotNamed,
} from '#lib/features/sandboxes/lib/create/create-sandbox-placement.ts';
import {
	toCreateSandbox,
	toSandboxQuoteRequest,
	unresolvedReferences,
	withAcceptedPrice,
} from '#lib/features/sandboxes/lib/create/create-sandbox-request.ts';
import {
	type CreateSandboxValues,
	createDefaultValues,
	createSandboxSchema,
	type SandboxEnvironmentPreset,
} from '#lib/features/sandboxes/lib/create/create-sandbox-schema.ts';
import { createSandboxFieldErrors } from '#lib/features/sandboxes/lib/create/create-sandbox-server-errors.ts';
import {
	CreateSandboxStep,
	firstStepWithError,
	previousStep,
} from '#lib/features/sandboxes/lib/create/create-sandbox-steps.ts';
import {
	type PlacementError,
	placementError,
} from '#lib/features/sandboxes/lib/placement-errors.ts';
import {
	joinsEnvironmentNetwork,
	OUTSIDE_PROJECTS_LABEL,
} from '#lib/features/sandboxes/lib/sandbox-environment.ts';
import { sandboxHref } from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import { goto } from '$app/navigation';

export const SANDBOX_CREATED = 'created';

export interface SandboxCreationSetup {
	drafts: SandboxCreationDrafts;
	draft: SandboxCreationDraft | null;
	pinnedMachineId: string | null;
	presetEnvironment: SandboxEnvironmentPreset | null;
	presetSnapshot: string | null;
}

export interface SandboxCreationOptions
	extends Omit<SandboxCreationSetup, 'drafts'> {
	close: () => void;
	limits: OrganizationLimits;
	pinnedMachineId: string | null;
	presetEnvironment: SandboxEnvironmentPreset | null;
	presetSnapshot: string | null;
	snapshots: readonly Snapshot[];
	usage: OrganizationUsageOverview | undefined;
}

export interface SandboxCreationDraft {
	step: CreateSandboxStep;
	values: CreateSandboxValues;
}

export class SandboxCreationDrafts {
	#active: SandboxCreation | null = null;

	track = (creation: SandboxCreation): (() => void) => {
		this.#active = creation;
		return () => {
			if (this.#active === creation) this.#active = null;
		};
	};

	get active(): boolean {
		return this.#active !== null;
	}

	capture = (): SandboxCreationDraft | null =>
		this.#active?.captureDraft() ?? null;
}

interface SandboxSubmitMeta {
	advance: boolean;
}

interface SandboxFormConfig {
	advance: () => void;
	correct: () => void;
	create: (values: CreateSandboxValues) => Promise<void>;
	defaultValues: () => CreateSandboxValues;
	showInvalid: () => Promise<void>;
	limits: () => OrganizationLimits;
}

interface PlacementFailure {
	error: PlacementError;
	quote: Quote | undefined;
}

const QUOTE_DEBOUNCE_MILLISECONDS = 350;
const CREATE_SANDBOX_FAILURE = 'Failed to create sandbox';
const MAX_CORRECTION_PASSES = 3;
const TARGET_SEPARATOR = ' / ';
const DEFAULT_SUBMIT_META: SandboxSubmitMeta = { advance: false };

function hasCorrections(corrections: CreateSandboxFieldCorrections): boolean {
	return Object.keys(corrections).length > 0;
}

function createSandboxForm(config: SandboxFormConfig) {
	return createAppForm(() => ({
		defaultValues: config.defaultValues(),
		onSubmitMeta: DEFAULT_SUBMIT_META,
		validationLogic: keepServerErrorsOnBlur,
		validators: { onDynamic: createSandboxSchema(config.limits()) },
		onSubmit: async ({ meta, value }) => {
			if (meta.advance) config.advance();
			else await config.create(value);
		},
		onSubmitInvalid: config.showInvalid,
		listeners: { onChange: config.correct },
	}));
}

type CreateSandboxForm = ReturnType<typeof createSandboxForm>;

export class SandboxCreation {
	step: CreateSandboxStep = $state(CreateSandboxStep.Source);
	direction: StepDirection = $state(StepDirection.Forward);
	readonly form: CreateSandboxForm;
	readonly #options: () => SandboxCreationOptions;
	readonly #permission = getOrganizationPermission();
	readonly #values: { readonly current: CreateSandboxValues };
	readonly #isDirty: { readonly current: boolean };
	readonly #sandboxCreation = new IdempotentSubmission();
	readonly #createMutation = createMutation(() => {
		const options = createSandboxMutationOptions();
		return {
			...options,
			meta: {
				...options.meta,
				failure: (error: unknown) =>
					placementError(error) === null &&
					Object.keys(createSandboxFieldErrors(error)).length === 0
						? CREATE_SANDBOX_FAILURE
						: undefined,
			},
		};
	});
	#formElement: HTMLFormElement | null = null;
	#rentsGpu = false;
	#placementFailure: PlacementFailure | null = $state.raw(null);

	readonly #projectQuery;
	readonly #environmentQuery;
	readonly #machineQuery;
	readonly #secretsQuery;
	readonly #volumesQuery;
	readonly #quoteRequest: Debounced<QuoteRequest | null>;
	readonly #quote;
	readonly availableSnapshots = $derived.by(() =>
		this.#options().snapshots.filter(
			(snapshot) => snapshot.state === SnapshotState.Active
		)
	);
	readonly #defaultValues = $derived.by(() =>
		createDefaultValues(
			this.#options().pinnedMachineId,
			this.#presetSnapshot(),
			this.#options().presetEnvironment
		)
	);
	readonly selectedSnapshot = $derived(
		snapshotNamed(this.availableSnapshots, this.values.snapshot)
	);
	readonly usesGpu = $derived(
		sandboxUsesGpu(this.values, this.selectedSnapshot)
	);
	readonly gpuOptions = $derived.by(() => gpuOptionsFor(this.#options().usage));
	readonly gpuAvailable = $derived.by(() =>
		gpuAvailableFor(this.#options().usage)
	);
	readonly availableVolumes = $derived.by(() =>
		(this.#volumesQuery.data ?? []).filter(
			(volume) => volume.state === VolumeState.Ready
		)
	);
	readonly #validation = $derived.by(() =>
		createSandboxSchema(this.#options().limits).safeParse(this.values)
	);
	readonly quotable = $derived(this.#validation.success);
	readonly joinsNetwork = $derived(joinsEnvironmentNetwork(this.values));
	readonly #machineId: string | null = $derived.by(() => {
		if (this.joinsNetwork)
			return this.#environmentQuery.data?.machineId ?? null;
		const { machineId, placementKind } = this.values;
		return placementKind === PlacementKind.Pinned && machineId !== ''
			? machineId
			: null;
	});
	readonly isolatesWithContainers: boolean = $derived.by(
		() =>
			this.#machineId !== null &&
			this.#machineQuery.data?.containerIsolation === true
	);
	readonly envReferences: EnvReferenceSources | null = $derived.by(() =>
		this.values.environmentId
			? {
					[EnvScope.Project]: this.#projectQuery.data?.env,
					[EnvScope.Environment]: this.#environmentQuery.data?.env,
				}
			: null
	);
	readonly #currentQuoteRequest = $derived.by(() => {
		const environmentMachineId = this.#environmentQuery.data?.machineId ?? null;
		try {
			return toSandboxQuoteRequest(
				toCreateSandbox(this.values, undefined, this.#volumesQuery.data ?? []),
				environmentMachineId
			);
		} catch {
			return toSandboxQuoteRequest(
				toCreateSandbox(this.values),
				environmentMachineId
			);
		}
	});
	readonly hasQuote = $derived(
		this.quotable && this.#currentQuoteRequest !== null
	);
	#acceptedPriceCardId = $derived.by(() => this.#quote.data?.priceCardId);
	readonly placementFailure: PlacementError | null = $derived.by(() => {
		const failure = this.#placementFailure;
		if (!failure) return null;
		const superseded =
			failure.error.kind === ApiErrorCode.PriceChanged &&
			this.#quote.data !== failure.quote;
		return superseded ? null : failure.error;
	});
	readonly shownQuote = $derived.by(() =>
		this.placementFailure?.kind === ApiErrorCode.PriceChanged
			? { data: this.placementFailure.quote, isError: false, isPending: false }
			: this.#quote
	);

	constructor(options: () => SandboxCreationOptions) {
		this.#options = options;
		this.step = this.#initialStep();
		this.form = createSandboxForm({
			advance: () => this.#go(CreateSandboxStep.Review),
			correct: this.#correct,
			create: this.#create,
			defaultValues: () => this.#defaultValues,
			showInvalid: this.#showInvalid,
			limits: () => this.#options().limits,
		});
		const { draft } = this.#options();
		if (draft) {
			this.form.reset(draft.values, { keepDefaultValues: true });
			this.step = draft.step;
		}
		this.#rentsGpu = this.#gpuRequested();
		this.#values = this.form.useSelector((state) => state.values);
		this.#isDirty = this.form.useSelector((state) => state.isDirty);
		this.#projectQuery = createQuery(() => ({
			...projectQueryOptions(this.values.projectId),
			enabled: this.values.projectId !== '',
		}));
		this.#environmentQuery = createQuery(() => ({
			...environmentQueryOptions(this.values.environmentId),
			enabled: this.values.environmentId !== '',
		}));
		this.#machineQuery = createQuery(() => ({
			...listingQueryOptions(this.#machineId ?? ''),
			enabled: this.#machineId !== null,
			retry: false,
		}));
		this.#secretsQuery = createQuery(() => ({
			...allSecretsQueryOptions(),
			enabled: this.#permission.can({ secrets: ['read'] }),
			retry: false,
		}));
		this.#volumesQuery = createQuery(() => ({
			...allVolumesQueryOptions(),
			enabled: this.#permission.can({ volumes: ['read'] }),
			retry: false,
		}));
		this.#quoteRequest = new Debounced(
			() => (this.hasQuote ? this.#currentQuoteRequest : null),
			QUOTE_DEBOUNCE_MILLISECONDS
		);
		this.#quote = createQuery(() =>
			sandboxQuoteQueryOptions(this.#quoteRequest.current)
		);
	}

	get values(): CreateSandboxValues {
		return this.#values.current;
	}

	get secrets() {
		return this.#secretsQuery.data;
	}

	get hasDraft(): boolean {
		return this.#isDirty.current;
	}

	get targetLabel(): string {
		if (!this.values.environmentId) return OUTSIDE_PROJECTS_LABEL;
		return [this.#projectQuery.data?.name, this.#environmentQuery.data?.name]
			.filter(Boolean)
			.join(TARGET_SEPARATOR);
	}

	get rentsWholeMachine(): boolean {
		const { placementKind, wholeMachine } = this.values;
		return (
			!this.joinsNetwork &&
			placementKind === PlacementKind.Pinned &&
			wholeMachine
		);
	}

	get cpuClass(): CpuClass {
		return this.usesGpu ? CpuClass.Dedicated : this.values.cpuClass;
	}

	get quoting(): boolean {
		return (
			this.hasQuote && (this.#quoteRequest.pending || this.shownQuote.isPending)
		);
	}

	submit = (
		event: SubmitEvent & { currentTarget: EventTarget & HTMLFormElement }
	): void => {
		this.#formElement = event.currentTarget;
		if (this.step === CreateSandboxStep.Review) {
			void this.form.handleSubmit({ advance: false });
		} else if (this.step === CreateSandboxStep.Basics) {
			void this.form.handleSubmit({ advance: true });
		} else if (this.step !== CreateSandboxStep.Source) {
			this.#go(CreateSandboxStep.Basics, StepDirection.Backward);
		}
	};

	chooseSource = (source: CreateSandboxValues['source']): void => {
		this.form.setFieldValue('source', source, { dontUpdateMeta: true });
		this.#correct();
		this.#go(CreateSandboxStep.Basics);
	};

	choosePlacement = (placementKind: PlacementKind): void => {
		if (this.form.state.values.placementKind !== placementKind) {
			this.form.setFieldValue('placementKind', placementKind);
		}
		this.#go(
			placementKind === PlacementKind.Pinned
				? CreateSandboxStep.PlacementMachine
				: CreateSandboxStep.PlacementAny
		);
	};

	openStep = (step: CreateSandboxStep): void => {
		this.#go(step);
	};

	back = (): void => {
		const previous = previousStep(this.step);
		if (previous !== null) this.#go(previous, StepDirection.Backward);
	};

	useMachine = (alternative: PlacementAlternative): void => {
		this.#pinMachine(alternative.machineId);
		this.#placementFailure = null;
	};

	rentWholeMachine = (wholeMachine: boolean): void => {
		const machineId = this.shownQuote.data?.machineId;
		if (wholeMachine && machineId) this.#pinMachine(machineId);
		this.form.setFieldValue('wholeMachine', wholeMachine);
	};

	captureDraft = (): SandboxCreationDraft => ({
		step: this.step,
		values: this.form.state.values,
	});

	#go(
		step: CreateSandboxStep,
		direction: StepDirection = StepDirection.Forward
	): void {
		this.direction = direction;
		this.step = step;
	}

	#initialStep(): CreateSandboxStep {
		return this.#options().presetSnapshot === null
			? CreateSandboxStep.Source
			: CreateSandboxStep.Basics;
	}

	#pinMachine(machineId: string): void {
		const values = this.form.state.values;
		if (values.placementKind !== PlacementKind.Pinned) {
			this.form.setFieldValue('placementKind', PlacementKind.Pinned);
		}
		if (values.machineId !== machineId) {
			this.form.setFieldValue('machineId', machineId);
		}
	}

	#correct = (): void => {
		for (let pass = 0; pass < MAX_CORRECTION_PASSES; pass++) {
			const corrections = fieldCorrectionsFor(
				this.#options().usage,
				this.form.state.values
			);
			if (!hasCorrections(corrections)) break;
			this.#applyCorrections(corrections);
		}
		this.#syncGpuChoices();
	};

	#presetSnapshot(): Pick<Snapshot, 'name' | 'gpu'> | null {
		const { presetSnapshot } = this.#options();
		if (presetSnapshot === null) return null;
		return (
			snapshotNamed(this.availableSnapshots, presetSnapshot) ?? {
				name: presetSnapshot,
				gpu: 0,
			}
		);
	}

	#gpuRequested(): boolean {
		const values = this.form.state.values;
		return sandboxUsesGpu(
			values,
			snapshotNamed(this.availableSnapshots, values.snapshot)
		);
	}

	#syncGpuChoices(): void {
		const rentsGpu = this.#gpuRequested();
		if (rentsGpu === this.#rentsGpu) return;
		this.#rentsGpu = rentsGpu;
		const options = { dontRunListeners: true };
		this.form.setFieldValue('interruptible', rentsGpu, options);
		if (rentsGpu) {
			this.form.setFieldValue(
				'capabilities',
				(capabilities) =>
					capabilities.filter(
						(capability) => capability !== GuestCapability.Docker
					),
				options
			);
		}
	}

	#applyCorrections(corrections: CreateSandboxFieldCorrections): void {
		const options = { dontRunListeners: true };
		if (corrections.gpu !== undefined) {
			this.form.setFieldValue('gpu', corrections.gpu, options);
		}
		if (corrections.gpuType !== undefined) {
			this.form.setFieldValue('gpuType', corrections.gpuType, options);
		}
	}

	#showInvalid = async (): Promise<void> => {
		const issues = this.#validation.error?.issues ?? [];
		await this.#reveal(issues.map(({ path }) => String(path[0])));
		focusFirstInvalidField(this.#formElement);
	};

	async #reveal(fields: readonly string[]): Promise<void> {
		const step = firstStepWithError(fields, this.values.placementKind);
		if (step !== null) this.#go(step, StepDirection.Backward);
		await tick();
	}

	#create = async (values: CreateSandboxValues): Promise<void> => {
		const secrets = this.#secretsQuery.data ?? [];
		const volumes = this.#volumesQuery.data ?? [];
		const referenceErrors = unresolvedReferences(values, secrets, volumes);
		if (Object.keys(referenceErrors).length > 0) {
			await this.#showErrors(referenceErrors);
			return;
		}
		const sandbox = toCreateSandbox(values, secrets, volumes);
		await submitMutation(() => this.#submitSandbox(sandbox));
	};

	#submitSandbox = async (sandbox: CreateSandbox): Promise<void> => {
		this.#placementFailure = null;
		const body = withAcceptedPrice(sandbox, this.#acceptedPriceCardId);
		const created = await this.#sandboxCreation
			.send(body, (headers) =>
				this.#createMutation.mutateAsync({ body, headers })
			)
			.catch((error: unknown) => {
				this.#recordPlacementFailure(error);
				void this.#showFieldErrors(error);
				throw error;
			});
		this.#options().close();
		void goto(sandboxHref(created.id));
	};

	async #showFieldErrors(error: unknown): Promise<void> {
		const errors = createSandboxFieldErrors(error);
		if (Object.keys(errors).length === 0) return;
		await this.#showErrors(errors);
	}

	async #showErrors(
		errors: ApiFieldErrors<keyof CreateSandboxValues>
	): Promise<void> {
		await this.#reveal(Object.keys(errors));
		setServerFieldErrors(this.form, errors);
		focusFirstInvalidField(this.#formElement);
	}

	#recordPlacementFailure(error: unknown): void {
		const failure = placementError(error);
		this.#placementFailure = failure
			? { error: failure, quote: this.#quote.data }
			: null;
		if (failure?.kind === ApiErrorCode.PriceChanged) {
			this.#acceptedPriceCardId = failure.quote.priceCardId;
		}
	}
}
