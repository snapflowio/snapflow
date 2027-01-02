/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type AdminOrganization,
	OrganizationSuspensionKind,
	type SuspendAccount,
} from '@snapflow/api-client';
import { createMutation } from '@tanstack/svelte-query';
import {
	type AdminOrganizationSuspension,
	liftPaymentSuspensionMutationOptions,
	suspendOrganizationMutationOptions,
	suspendPaymentsMutationOptions,
	unsuspendOrganizationMutationOptions,
} from '#lib/api/admin/organizations.ts';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { confirm } from '#lib/components/ui/modal/confirm.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import SuspendOrganizationModal from '#lib/features/admin/components/organizations/suspend-organization-modal.svelte';
import SuspendPaymentsModal from '#lib/features/admin/components/organizations/suspend-payments-modal.svelte';
import { downloadJson } from '#lib/features/admin/lib/json-download.ts';
import { copyId } from '#lib/features/admin/lib/lists/admin-list.ts';
import { organizationReductionsHref } from '#lib/features/admin/lib/lists/earnings-reductions-list.ts';
import Ban from '~icons/keyline-icons/ban-two-tone';
import CircleMinus from '~icons/keyline-icons/circle-minus-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import CreditCard from '~icons/keyline-icons/credit-card-two-tone';
import RotateCcw from '~icons/keyline-icons/rotate-ccw-two-tone';

const SUSPEND_BATCH_FILE_PREFIX = 'suspend-payments';
const LIFT_BATCH_FILE_PREFIX = 'lift-payment-suspension';

function unsuspendable(organization: AdminOrganization): boolean {
	return (
		!organization.deletedAt &&
		organization.suspensionKinds.some(
			(kind) => kind !== OrganizationSuspensionKind.PaymentReview
		)
	);
}

function paymentsSuspended(organization: AdminOrganization): boolean {
	return organization.suspensionKinds.includes(
		OrganizationSuspensionKind.PaymentReview
	);
}

export class AdminOrganizationActions {
	readonly #suspendPayments = createMutation(() =>
		suspendPaymentsMutationOptions()
	);
	readonly #liftPaymentSuspension = createMutation(() =>
		liftPaymentSuspensionMutationOptions()
	);
	readonly #suspend = createMutation(() =>
		suspendOrganizationMutationOptions()
	);
	readonly #unsuspend = createMutation(() =>
		unsuspendOrganizationMutationOptions()
	);

	#openSuspend(organization: AdminOrganization): void {
		void modals.open(SuspendOrganizationModal, {
			organization,
			onSuspend: (suspension: AdminOrganizationSuspension) =>
				this.#suspend.mutateAsync(suspension),
		});
	}

	#confirmUnsuspend(organization: AdminOrganization): void {
		void confirm({
			title: 'Unsuspend organization',
			text: [
				'Unsuspending ',
				{ text: organization.name, bold: true },
				' lets its members change resources again.',
			],
			confirmLabel: 'Unsuspend organization',
			action: () => this.#unsuspend.mutateAsync(organization),
		});
	}

	#openSuspendPayments(organization: AdminOrganization): void {
		void modals.open(SuspendPaymentsModal, {
			organization,
			onSuspend: async (suspension: SuspendAccount) => {
				const batch = await this.#suspendPayments.mutateAsync({
					organization,
					suspension,
				});
				downloadJson(batch, `${SUSPEND_BATCH_FILE_PREFIX}-${organization.id}`);
			},
		});
	}

	#confirmLiftPaymentSuspension(organization: AdminOrganization): void {
		void confirm({
			title: 'Lift payment suspension',
			text: [
				{ text: organization.name, bold: true },
				' can pay and start work again. If the escrow is suspended too, you get a batch file for the compliance Safe that ends it.',
			],
			confirmLabel: 'Lift suspension',
			action: async () => {
				const { batch } =
					await this.#liftPaymentSuspension.mutateAsync(organization);
				if (batch) {
					downloadJson(batch, `${LIFT_BATCH_FILE_PREFIX}-${organization.id}`);
				}
			},
		});
	}

	#paymentActions(organization: AdminOrganization) {
		const suspended = paymentsSuspended(organization);
		return [
			{
				id: 'suspend-payments',
				icon: CreditCard,
				label: 'Suspend payments for fraud',
				onSelect: () => this.#openSuspendPayments(organization),
				visible: !organization.deletedAt && !suspended,
			},
			{
				id: 'lift-payment-suspension',
				icon: RotateCcw,
				label: 'Lift payment suspension',
				onSelect: () => this.#confirmLiftPaymentSuspension(organization),
				visible: !organization.deletedAt && suspended,
			},
		];
	}

	headerActions = (organization: AdminOrganization): HeaderAction[] => {
		const active = !organization.deletedAt;
		return [
			{
				id: 'earnings-reductions',
				label: 'Earnings reductions',
				icon: CircleMinus,
				href: organizationReductionsHref(organization.id),
			},
			{
				id: 'unsuspend',
				label: 'Unsuspend',
				icon: RotateCcw,
				onSelect: () => this.#confirmUnsuspend(organization),
				visible: unsuspendable(organization),
			},
			{
				id: 'suspend',
				label: 'Suspend',
				icon: Ban,
				onSelect: () => this.#openSuspend(organization),
				visible: active && !organization.suspended,
			},
		];
	};

	rowActions = (organization: AdminOrganization): ResourceRowAction[] => {
		const active = !organization.deletedAt;
		return [
			{
				icon: RotateCcw,
				label: 'Unsuspend',
				onSelect: () => this.#confirmUnsuspend(organization),
				visible: unsuspendable(organization),
			},
			{
				icon: Ban,
				label: 'Suspend',
				onSelect: () => this.#openSuspend(organization),
				visible: active && !organization.suspended,
			},
			...this.#paymentActions(organization),
			{
				icon: Copy,
				label: 'Copy ID',
				onSelect: () => copyId(organization.id),
			},
		];
	};
}
