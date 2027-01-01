/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { DeploymentListItem } from '@snapflow/api-client';
import {
	createInfiniteQuery,
	createMutation,
	createQuery,
	keepPreviousData,
} from '@tanstack/svelte-query';
import {
	cursorPageItems,
	cursorPages,
} from '#lib/api/client/cursor-pagination.ts';
import {
	cancelDeploymentMutationOptions,
	deleteDeploymentMutationOptions,
	deploymentQueryOptions,
	deploymentsInfiniteQueryOptions,
	killDeploymentMutationOptions,
} from '#lib/api/deployments.ts';
import type { ResourceFilterTag } from '#lib/components/resource/resource-options.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import {
	canCancelDeployment,
	canKillDeployment,
	DEPLOYMENT_PANEL_PARAM,
	deleteDeploymentCopy,
	deploymentsSearchSchema,
	isDeploymentActive,
	killDeploymentCopy,
} from '#lib/features/deployments/lib/deployment-status.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { PREVIEW_PANEL_PARAM } from '#lib/features/previews/lib/preview.ts';
import {
	ServicePage,
	serviceHref,
	servicePageHref,
} from '#lib/features/services/lib/navigation/service-routes.ts';
import { OpenRowParam } from '#lib/routing/open-row-param.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { sentenceCase } from '#lib/utils/text.ts';
import { goto } from '$app/navigation';
import Ban from '~icons/keyline-icons/ban-two-tone';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import Scroll from '~icons/keyline-icons/scroll-two-tone';
import SquareArrowOutUpRight from '~icons/keyline-icons/square-arrow-out-up-right-two-tone';
import Square from '~icons/keyline-icons/square-two-tone';

export function deploymentOwnerLink({
	service,
	previewDeploymentId,
}: DeploymentListItem): { label: string; href: string } | null {
	if (!service) return null;
	if (!previewDeploymentId) {
		return {
			label: 'Open service',
			href: serviceHref(service, service.projectId),
		};
	}
	const params = new URLSearchParams({
		[PREVIEW_PANEL_PARAM]: previewDeploymentId,
	});
	return {
		label: 'View preview',
		href: `${servicePageHref(service, service.projectId, ServicePage.Previews)}?${params}`,
	};
}

export class DeploymentsList {
	readonly #permission = getOrganizationPermission();
	readonly #params = new SearchParams(deploymentsSearchSchema);
	readonly #serviceId: () => string | undefined;

	readonly search = this.#params.text('search');
	readonly query;
	readonly cancelMutation = createMutation(() =>
		cancelDeploymentMutationOptions()
	);
	readonly killMutation = createMutation(() => killDeploymentMutationOptions());
	readonly deleteMutation = createMutation(() =>
		deleteDeploymentMutationOptions()
	);

	readonly canCancel = $derived(
		this.#permission.can({ deployments: ['cancel'] })
	);
	readonly status = $derived(this.#params.current.status);
	readonly kind = $derived(this.#params.current.kind);
	readonly deployments: readonly DeploymentListItem[] = $derived.by(() =>
		cursorPageItems(this.query.data)
	);
	readonly panel = new OpenRowParam(
		() => this.deployments,
		(deployment) => deployment.id,
		{ param: DEPLOYMENT_PANEL_PARAM }
	);
	readonly #unlisted;
	readonly opened: DeploymentListItem | null = $derived.by(() => {
		if (this.panel.openId === null) return null;
		if (this.panel.row) return this.panel.row;
		const deployment = this.#unlisted.data;
		return deployment?.id === this.panel.openId ? deployment : null;
	});
	readonly openError: string | null = $derived.by(() =>
		this.panel.openId !== null && this.opened === null
			? (this.#unlisted.error?.message ?? null)
			: null
	);
	readonly filterTags: ResourceFilterTag[] = $derived(
		[
			this.status && {
				field: 'Status',
				value: sentenceCase(this.status),
				onRemove: () => void this.#params.update({ status: undefined }),
			},
			this.kind && {
				field: 'Type',
				value: sentenceCase(this.kind),
				onRemove: () => void this.#params.update({ kind: undefined }),
			},
		].filter((tag) => tag !== undefined)
	);

	constructor(serviceId: () => string | undefined = () => undefined) {
		this.#serviceId = serviceId;
		this.query = createInfiniteQuery(() => ({
			...deploymentsInfiniteQueryOptions({
				q: this.#params.current.search.trim() || undefined,
				serviceId: this.#serviceId(),
				status: this.status,
				kind: this.kind,
			}),
			...cursorPages,
			placeholderData: keepPreviousData,
		}));
		this.#unlisted = createQuery(() => ({
			...deploymentQueryOptions(this.panel.openId ?? ''),
			enabled:
				this.panel.openId !== null &&
				this.panel.row === null &&
				!this.query.isPending,
		}));
	}

	setStatus = (values: readonly string[]): void => {
		const status = deploymentsSearchSchema.shape.status.parse(values.at(-1));
		void this.#params.update({ status });
	};

	setKind = (values: readonly string[]): void => {
		const kind = deploymentsSearchSchema.shape.kind.parse(values.at(-1));
		void this.#params.update({ kind });
	};

	clearSearchAndFilters = (): void => {
		this.search.value = '';
		void this.#params.update({
			search: '',
			status: undefined,
			kind: undefined,
		});
	};

	loadMore = (): void => {
		void this.query.fetchNextPage();
	};

	requestDelete = (deployment: DeploymentListItem): void => {
		void confirm({
			...deleteDeploymentCopy(deployment),
			tone: ConfirmTone.Danger,
			action: async () => {
				await this.deleteMutation.mutateAsync(deployment);
				if (this.panel.openId === deployment.id) this.panel.close();
			},
		});
	};

	requestKill = (deployment: DeploymentListItem): void => {
		void confirm({
			...killDeploymentCopy(deployment),
			tone: ConfirmTone.Danger,
			action: () => this.killMutation.mutateAsync(deployment),
		});
	};

	rowActions = (deployment: DeploymentListItem): ResourceRowAction[] => {
		const owner = deploymentOwnerLink(deployment);
		return [
			{
				icon: Scroll,
				label: 'View logs',
				onSelect: () => this.panel.open(deployment.id),
			},
			{
				icon: SquareArrowOutUpRight,
				label: owner?.label ?? 'Open service',
				onSelect: () => {
					if (owner) void goto(owner.href);
				},
				visible: owner !== null && this.#serviceId() === undefined,
			},
			{
				icon: Ban,
				label: 'Cancel',
				onSelect: () => this.cancelMutation.mutate(deployment),
				visible: this.canCancel && canCancelDeployment(deployment),
			},
			{
				icon: Square,
				label: 'Kill',
				destructive: true,
				onSelect: () => this.requestKill(deployment),
				visible: this.canCancel && canKillDeployment(deployment),
			},
			{
				icon: Bin2,
				label: 'Delete',
				destructive: true,
				onSelect: () => this.requestDelete(deployment),
				visible: this.canCancel && !isDeploymentActive(deployment),
			},
		];
	};
}
