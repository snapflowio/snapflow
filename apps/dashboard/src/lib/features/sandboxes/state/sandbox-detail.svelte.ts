/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	DomainOwnerKind,
	type MachineFull,
	type Sandbox,
	WorkloadDesiredState,
} from '@snapflow/api-client';
import {
	createQuery,
	useIsMutating,
	useQueryClient,
} from '@tanstack/svelte-query';
import { createContext } from 'svelte';
import { ownedDomainsQueryOptions } from '#lib/api/domains.ts';
import { isNotFoundError } from '#lib/api/errors/snapflow-error.ts';
import { allMachinesQueryOptions } from '#lib/api/machines/machines.ts';
import { sandboxForksQueryOptions } from '#lib/api/sandboxes/sandbox-forks.ts';
import { sandboxActionMutationFilters } from '#lib/api/sandboxes/sandbox-lifecycle.ts';
import {
	sandboxChangeQueryKeys,
	sandboxPriceQueryOptions,
	sandboxQueryOptions,
} from '#lib/api/sandboxes/sandboxes.ts';
import {
	type SidebarHint,
	SidebarHintTone,
	type SidebarPaneGroup,
} from '#lib/components/page/sidebar-pane.svelte.ts';
import { domainsHint } from '#lib/features/domains/lib/domains-hint.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { CHANGE_ENVIRONMENT_PERMISSION } from '#lib/features/sandboxes/lib/sandbox-environment.ts';
import { sandboxPaneGroups } from '#lib/features/sandboxes/lib/sandbox-navigation.ts';
import { liveForks } from '#lib/features/sandboxes/lib/sandbox-recovery.ts';
import { SandboxPage } from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import { pluralize } from '#lib/utils/text.ts';
import { page } from '$app/state';

export class SandboxDetail {
	readonly query;
	readonly priceQuery;
	readonly forksQuery;
	readonly #domainsQuery;
	readonly #machinesQuery;
	readonly #sandboxId: () => string;
	readonly #queryClient = useQueryClient();
	readonly #runningActions = useIsMutating(sandboxActionMutationFilters);
	readonly #permission = getOrganizationPermission();
	readonly canWrite = $derived(this.#permission.can({ sandboxes: ['write'] }));
	readonly canDelete = $derived(
		this.#permission.can({ sandboxes: ['delete'] })
	);
	readonly canChangeEnvironment = $derived(
		this.#permission.can(CHANGE_ENVIRONMENT_PERMISSION)
	);
	readonly canReadBilling = $derived(
		this.#permission.can({ billing: ['read'] })
	);
	readonly #canReadDomains = $derived(
		this.#permission.can({ domains: ['read'] })
	);
	readonly canReadSecrets = $derived(
		this.#permission.can({ secrets: ['read'] })
	);
	readonly canUseSecrets = $derived(
		this.#permission.can({ secrets: ['use'], sandboxes: ['write'] })
	);
	readonly canReadEnvironments = $derived(
		this.#permission.can({ environments: ['read'] })
	);
	readonly #canReadMachines = $derived(
		this.#permission.can({ machines: ['read'] })
	);
	readonly machineId: string | null = $derived.by(
		() => this.query.data?.machineId ?? null
	);
	readonly machine: MachineFull | null = $derived.by(
		() =>
			this.#machinesQuery.data?.find(({ id }) => id === this.machineId) ?? null
	);
	readonly deleted: boolean = $derived.by(
		() =>
			this.query.data?.desiredState === WorkloadDesiredState.Destroyed ||
			isNotFoundError(this.query.error)
	);
	readonly liveForkCount: number = $derived.by(
		() => liveForks(this.forksQuery.data?.forks ?? []).length
	);
	readonly paneGroups: readonly SidebarPaneGroup[] = $derived.by(() =>
		sandboxPaneGroups({
			sandboxId: this.#sandboxId(),
			routeId: page.route.id,
			canOpen: this.#canOpen,
			hint: this.#hint,
		})
	);

	constructor(sandboxId: () => string) {
		this.#sandboxId = sandboxId;
		this.query = createQuery(() => sandboxQueryOptions(sandboxId()));
		this.priceQuery = createQuery(() => sandboxPriceQueryOptions(sandboxId()));
		this.forksQuery = createQuery(() => sandboxForksQueryOptions(sandboxId()));
		this.#domainsQuery = createQuery(() => ({
			...ownedDomainsQueryOptions({
				kind: DomainOwnerKind.Sandbox,
				id: sandboxId(),
			}),
			enabled: this.#canReadDomains,
		}));
		this.#machinesQuery = createQuery(() => ({
			...allMachinesQueryOptions(),
			enabled: this.#canReadMachines && this.machineId !== null,
		}));
	}

	get sandboxId(): string {
		return this.#sandboxId();
	}

	get sandbox(): Sandbox {
		const sandbox = this.query.data;
		if (!sandbox) {
			throw new Error('The sandbox detail was read before the sandbox loaded');
		}
		return sandbox;
	}

	get pending(): boolean {
		return this.#runningActions.current > 0;
	}

	#canOpen = (target: SandboxPage): boolean => {
		switch (target) {
			case SandboxPage.Terminal:
			case SandboxPage.Files:
			case SandboxPage.Desktop:
				return this.canWrite;
			case SandboxPage.Domains:
				return this.#canReadDomains;
			default:
				return true;
		}
	};

	#hint = (target: SandboxPage): SidebarHint | undefined => {
		switch (target) {
			case SandboxPage.Domains:
				return domainsHint(this.#domainsQuery.data ?? []);
			case SandboxPage.Recovery:
				return this.liveForkCount > 0
					? {
							tone: SidebarHintTone.Count,
							value: this.liveForkCount,
							label: pluralize(this.liveForkCount, 'fork'),
						}
					: undefined;
			default:
				return undefined;
		}
	};

	refresh = async (): Promise<void> => {
		await Promise.all(
			sandboxChangeQueryKeys(this.#sandboxId()).map((queryKey) =>
				this.#queryClient.invalidateQueries({ queryKey })
			)
		);
	};
}

export const [getSandboxDetail, setSandboxDetail] =
	createContext<SandboxDetail>();
