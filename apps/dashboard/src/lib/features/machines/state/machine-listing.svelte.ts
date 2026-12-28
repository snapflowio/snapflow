/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	AcceptableLegalAcceptanceKind,
	type HostMachine,
	LegalDocumentKind,
	ListingVisibility,
	type UpdateMachineListing,
} from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { watch } from 'runed';
import {
	acceptHostTermsMutationOptions,
	legalAcceptancesQueryOptions,
	needsAcceptance,
} from '#lib/api/account/terms.ts';
import {
	quietMutation,
	silentSuccessMutation,
} from '#lib/api/client/mutation-meta.ts';
import { hostProfileQueryOptions } from '#lib/api/host-profile.ts';
import {
	machineVerificationQueryOptions,
	requestBenchmarkMutationOptions,
	updateListingMutationOptions,
} from '#lib/api/listings.ts';
import { getPublicConfig, legalDocument } from '#lib/api/public-config.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import { openPayoutWalletChange } from '#lib/features/earnings/lib/earnings-dialogs.ts';
import ListMachineModal from '#lib/features/machines/components/listing/list-machine-modal.svelte';
import MachineRatesModal from '#lib/features/machines/components/listing/machine-rates-modal.svelte';
import {
	type MachineScheduling,
	machineScheduling,
} from '#lib/features/machines/lib/list/machine-list-params.ts';
import {
	parseTrafficCap,
	TRAFFIC_CAP_ERROR,
	trafficCapInput,
	trafficThisMonth,
} from '#lib/features/machines/lib/listing/host-listing.ts';
import {
	ratesEditRequested,
	withoutRatesEdit,
} from '#lib/features/machines/lib/listing/machine-listing-link.ts';
import { isListed } from '#lib/features/machines/lib/listing/machine-listing-status.ts';
import { staffPauseNotice } from '#lib/features/machines/lib/machine-format.ts';
import { HostPayoutReadiness } from '#lib/features/machines/state/host-payout-readiness.svelte.ts';
import { getMachineDetail } from '#lib/features/machines/state/machine-detail.svelte.ts';
import { goto } from '$app/navigation';
import { page } from '$app/state';

export const ListingBlocker = {
	Benchmark: 'benchmark',
	Rates: 'rates',
	PayoutWallet: 'payout-wallet',
	HostTerms: 'host-terms',
} as const;

export type ListingBlocker =
	(typeof ListingBlocker)[keyof typeof ListingBlocker];

export const LISTING_BLOCKER_REASON = {
	[ListingBlocker.Benchmark]: 'Rates and listing need a passed benchmark',
	[ListingBlocker.Rates]: 'Set rates to list the machine',
	[ListingBlocker.PayoutWallet]:
		'Set a screened payout wallet to list the machine',
	[ListingBlocker.HostTerms]:
		'A member who manages listings must accept the host terms',
} as const satisfies Record<ListingBlocker, string>;

const WITHDRAWN_AVAILABILITY_REASON =
	'Withdrawn. Return it to service from the menu.';

type ListingPatch = Partial<UpdateMachineListing>;

const RATES_OPTIONS = {
	size: ModalSize.Sheet,
	closeOnOutside: true,
} as const;
const CLEAR_RATES_REQUEST = { replace: true, reset: false } as const;
const NO_ACTIVE_ORGANIZATION = 'Select a team before you accept the host terms';

export class MachineListingState {
	readonly #detail = getMachineDetail();
	readonly #auth = getAuth();
	readonly #hostTerms = legalDocument(
		getPublicConfig(),
		LegalDocumentKind.HostTerms
	);
	readonly payout = new HostPayoutReadiness();
	readonly #update = createMutation(() =>
		silentSuccessMutation(updateListingMutationOptions())
	);
	readonly #publish = createMutation(() =>
		quietMutation(updateListingMutationOptions())
	);
	readonly #acceptTerms = createMutation(() =>
		quietMutation(acceptHostTermsMutationOptions())
	);
	readonly #acceptances = createQuery(() => legalAcceptancesQueryOptions());
	readonly benchmark = createMutation(() => requestBenchmarkMutationOptions());
	readonly profile = createQuery(() => hostProfileQueryOptions());
	readonly verification = createQuery(() =>
		machineVerificationQueryOptions(this.#detail.machine.id)
	);

	verificationOpen = $state(false);
	trafficCapDraft = $state<string | null>(null);

	readonly host: HostMachine | undefined = $derived(this.#detail.host);
	readonly loading = $derived(this.#detail.hostMachines.isPending);
	readonly loadError = $derived(this.#detail.hostMachines.error);
	readonly canWrite = $derived(this.#detail.canWriteListings);
	readonly canPause = $derived(this.#detail.canWrite);
	readonly pausePending = $derived(this.#detail.pending);
	readonly availability: MachineScheduling = $derived(
		machineScheduling(this.#detail.machine)
	);
	readonly canReadPayouts = $derived(this.payout.canRead);
	readonly saving = $derived(this.#update.isPending);
	readonly needsTerms = $derived(
		needsAcceptance(
			this.#acceptances.data,
			AcceptableLegalAcceptanceKind.HostTerms
		)
	);
	readonly blocker: ListingBlocker | null = $derived.by(() => {
		const host = this.host;
		if (!host) return null;
		if (!host.category) return ListingBlocker.Benchmark;
		if (!host.currentPriceCard) return ListingBlocker.Rates;
		if (this.payout.ready === false) return ListingBlocker.PayoutWallet;
		if (this.needsTerms && !this.canWrite) return ListingBlocker.HostTerms;
		return null;
	});
	readonly listReason: string | undefined = $derived(
		this.host?.listing.visibility === ListingVisibility.Private &&
			this.blocker !== null
			? LISTING_BLOCKER_REASON[this.blocker]
			: undefined
	);
	readonly availabilityReason: string | undefined = $derived(
		this.#detail.machine.draining
			? WITHDRAWN_AVAILABILITY_REASON
			: staffPauseNotice(this.#detail.machine)
	);
	readonly canList = $derived(
		this.host !== undefined &&
			!isListed(this.host) &&
			this.blocker === null &&
			this.canWrite
	);
	readonly egressBytes: string | null = $derived(
		this.host ? trafficThisMonth(this.host.listing, new Date()) : null
	);
	readonly trafficCapText: string = $derived(
		this.trafficCapDraft ??
			trafficCapInput(this.host?.listing.monthlyTrafficCapGb ?? null)
	);
	readonly trafficCapError: string | null = $derived(
		parseTrafficCap(this.trafficCapText) === undefined
			? TRAFFIC_CAP_ERROR
			: null
	);
	constructor() {
		watch(
			() =>
				this.host !== undefined &&
				this.canWrite &&
				ratesEditRequested(page.url),
			(requested) => {
				if (!requested) return;
				this.editRates();
				void goto(withoutRatesEdit(page.url), CLEAR_RATES_REQUEST);
			}
		);
	}

	editRates = (): void => {
		const host = this.host;
		if (!host) return;
		void modals.open(MachineRatesModal, { machine: host }, RATES_OPTIONS);
	};

	changeWallet = (): void => {
		openPayoutWalletChange(() => this.payout.wallet);
	};

	#listing(host: HostMachine, patch: ListingPatch): UpdateMachineListing {
		return {
			visibility: patch.visibility ?? host.listing.visibility,
			interruptibleEnabled:
				patch.interruptibleEnabled ?? host.listing.interruptibleEnabled,
			monthlyTrafficCapGb:
				patch.monthlyTrafficCapGb === undefined
					? host.listing.monthlyTrafficCapGb
					: patch.monthlyTrafficCapGb,
		};
	}

	save = (patch: ListingPatch, onSaved?: () => void): void => {
		const host = this.host;
		if (!(host && this.canWrite) || this.saving) return;
		this.#update.mutate(
			{ machine: host, listing: this.#listing(host, patch) },
			{ onSuccess: onSaved }
		);
	};

	setVisibility = (visibility: ListingVisibility): void => {
		if (visibility === ListingVisibility.Public) {
			this.openPublish();
			return;
		}
		this.save({ visibility });
	};

	setAvailability = (availability: MachineScheduling): void => {
		if (availability !== this.availability) this.#detail.toggleScheduling();
	};

	commitTrafficCap = (): void => {
		const host = this.host;
		const cap = parseTrafficCap(this.trafficCapText);
		if (!host || cap === undefined || this.saving) return;
		if (cap === host.listing.monthlyTrafficCapGb) {
			this.trafficCapDraft = null;
			return;
		}
		this.save({ monthlyTrafficCapGb: cap }, () => {
			this.trafficCapDraft = null;
		});
	};

	openPublish = (): void => {
		void modals.open(ListMachineModal, {
			listing: this,
			machineName: this.#detail.machine.name,
		});
	};

	publish = async (): Promise<void> => {
		const host = this.host;
		if (!host) return;
		if (this.needsTerms) {
			const organizationId = this.#auth.activeOrganizationId;
			if (!organizationId) throw new Error(NO_ACTIVE_ORGANIZATION);
			await this.#acceptTerms.mutateAsync({
				version: this.#hostTerms.current.version,
				organizationId,
			});
		}
		await this.#publish.mutateAsync({
			machine: host,
			listing: this.#listing(host, { visibility: ListingVisibility.Public }),
		});
	};

	requestBenchmark = (): void => {
		this.benchmark.mutate(this.#detail.machine.id);
	};
}
