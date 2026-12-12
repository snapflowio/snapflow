/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import ExternalLink from '@lucide/svelte/icons/external-link';
import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
import Square from '@lucide/svelte/icons/square';
import {
	type TemplateDeployment,
	TemplateDeploymentPhase,
	TemplateOutputKind,
} from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { watch } from 'runed';
import { createContext } from 'svelte';
import {
	sandboxActionMutationOptions,
	sandboxQueryOptions,
} from '#lib/api/sandboxes/sandboxes.ts';
import {
	retryTemplateDeploymentMutationOptions,
	templateDeploymentQueryOptions,
	templateQueryOptions,
} from '#lib/api/templates.ts';
import Play from '#lib/components/icons/play.svelte';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { canRetryDeployment } from '#lib/features/templates/lib/template-deployment-phase.ts';

const STARTABLE_PHASES: ReadonlySet<TemplateDeploymentPhase> = new Set([
	TemplateDeploymentPhase.Stopped,
]);
const STOPPABLE_PHASES: ReadonlySet<TemplateDeploymentPhase> = new Set([
	TemplateDeploymentPhase.Ready,
	TemplateDeploymentPhase.Unreachable,
	TemplateDeploymentPhase.Starting,
]);

export class TemplateDeploymentDetail {
	readonly query;
	readonly template;
	readonly sandbox;
	readonly #permission = getOrganizationPermission();
	readonly #sandboxAction;
	readonly #retry;

	readonly canWrite = $derived(this.#permission.can({ sandboxes: ['write'] }));
	readonly canDelete = $derived(
		this.#permission.can({ sandboxes: ['delete'] })
	);
	readonly canReadSecrets = $derived(
		this.#permission.can({ secrets: ['read'] })
	);
	readonly canDeleteData = $derived(
		this.#permission.can({ volumes: ['delete'] }) &&
			this.#permission.can({ secrets: ['delete'] })
	);
	readonly pending = $derived.by(
		() => this.#sandboxAction.isPending || this.#retry.isPending
	);

	readonly openUrl: string | undefined = $derived.by(
		() =>
			this.query.data?.outputs.find(
				(output) => output.kind === TemplateOutputKind.Url
			)?.value
	);

	readonly headerActions: HeaderAction[] = $derived.by(() => {
		const deployment = this.query.data;
		if (!deployment) return [];
		return [
			{
				id: 'start',
				label: 'Start',
				icon: Play,
				onSelect: () => this.#sandboxAction.mutate({ action: 'start' }),
				disabled: this.pending,
				visible: this.canWrite && STARTABLE_PHASES.has(deployment.phase),
			},
			{
				id: 'stop',
				label: 'Stop',
				icon: Square,
				onSelect: () => this.#sandboxAction.mutate({ action: 'stop' }),
				disabled: this.pending,
				visible: this.canWrite && STOPPABLE_PHASES.has(deployment.phase),
			},
			{
				id: 'retry',
				label: 'Retry',
				icon: RotateCcw,
				onSelect: () => this.#retry.mutate(),
				disabled: this.pending,
				visible: this.canWrite && canRetryDeployment(deployment),
			},
			{
				id: 'open',
				kind: 'primary',
				label: 'Open app',
				icon: ExternalLink,
				href: this.openUrl ?? '',
				external: true,
				visible:
					this.openUrl !== undefined &&
					deployment.phase === TemplateDeploymentPhase.Ready,
			},
		];
	});

	constructor(deploymentId: () => string) {
		this.query = createQuery(() =>
			templateDeploymentQueryOptions(deploymentId())
		);
		const templateId = $derived(this.query.data?.templateId);
		const sandboxId = $derived(this.query.data?.sandboxId ?? '');
		this.template = createQuery(() => ({
			...templateQueryOptions(templateId ?? ''),
			enabled: templateId !== undefined,
		}));
		this.sandbox = createQuery(() => ({
			...sandboxQueryOptions(sandboxId),
			enabled: sandboxId !== '',
		}));
		this.#sandboxAction = createMutation(() =>
			sandboxActionMutationOptions(sandboxId)
		);
		this.#retry = createMutation(() =>
			retryTemplateDeploymentMutationOptions(deploymentId())
		);
		watch(
			() => [this.sandbox.data?.state, this.sandbox.data?.desiredState],
			() => void this.query.refetch(),
			{ lazy: true }
		);
	}

	get deployment(): TemplateDeployment {
		const deployment = this.query.data;
		if (!deployment) {
			throw new Error(
				'The deployment detail was read before the deployment loaded'
			);
		}
		return deployment;
	}
}

export const [getTemplateDeploymentDetail, setTemplateDeploymentDetail] =
	createContext<TemplateDeploymentDetail>();
