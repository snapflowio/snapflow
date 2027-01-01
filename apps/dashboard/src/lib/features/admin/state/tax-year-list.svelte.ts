/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	InformationReturn,
	TaxFilingStatus,
	type TaxYearRecipient,
} from '@snapflow/api-client';
import { TAX_PROFILE_LIMITS } from '@snapflow/schemas/marketplace/constants/tax-profile.constants';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	adminTaxRecipientCopyMutationOptions,
	adminTaxYearQueryOptions,
	amendTaxFilingReferenceMutationOptions,
	fileTaxCorrectionMutationOptions,
	invalidateTaxProfileMutationOptions,
	retakeTaxYearFormMutationOptions,
	type TaxReturnKind,
	updateTaxFilingMutationOptions,
} from '#lib/api/admin/tax.ts';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import { sortRows } from '#lib/components/resource/resource-list.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import AdminReasonModal from '#lib/features/admin/components/shared/admin-reason-modal.svelte';
import TaxCorrectionModal from '#lib/features/admin/components/tax/tax-correction-modal.svelte';
import TaxFilingHistoryModal from '#lib/features/admin/components/tax/tax-filing-history-modal.svelte';
import TaxFormsModal from '#lib/features/admin/components/tax/tax-forms-modal.svelte';
import TaxReferenceModal from '#lib/features/admin/components/tax/tax-reference-modal.svelte';
import TaxYearFilesModal from '#lib/features/admin/components/tax/tax-year-files-modal.svelte';
import { adminFilter } from '#lib/features/admin/lib/lists/admin-filters.ts';
import {
	copyId,
	matchesFilter,
} from '#lib/features/admin/lib/lists/admin-list.ts';
import {
	INFORMATION_RETURN_LABEL,
	INFORMATION_RETURN_OPTIONS,
	selectedTaxYear,
	TAX_COPY_DELIVERY_OPTIONS,
	TAX_FILING_STATUS_OPTIONS,
	TAX_RETURN_KINDS,
	TAX_YEAR_DEFAULT_SORT,
	TAX_YEAR_FILTER_KEYS,
	TAX_YEAR_SORT_ACCESSORS,
	TAX_YEAR_SORT_OPTIONS,
	taxCopyDelivery,
	taxFilingRecorded,
	taxRecipientName,
	taxReturnReady,
	taxYearClosed,
	taxYearOptions,
	taxYearSearchSchema,
} from '#lib/features/admin/lib/lists/tax-year-list.ts';
import { AdminListControls } from '#lib/features/admin/state/admin-list-controls.svelte.ts';
import { PendingDownloads } from '#lib/features/admin/state/pending-downloads.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { downloadFile } from '#lib/utils/download-file.ts';
import { matchesSearch } from '#lib/utils/text.ts';
import Ban from '~icons/keyline-icons/ban-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import FileArrowDown from '~icons/keyline-icons/file-arrow-down-two-tone';
import FileCheck from '~icons/keyline-icons/file-check-two-tone';
import FilePen from '~icons/keyline-icons/file-pen-two-tone';
import FileSpreadsheet from '~icons/keyline-icons/file-spreadsheet-two-tone';
import Files from '~icons/keyline-icons/files-two-tone';
import Hash from '~icons/keyline-icons/hash-two-tone';
import History from '~icons/keyline-icons/history-two-tone';
import RefreshCw from '~icons/keyline-icons/refresh-cw-two-tone';

const MARK_FILED_COPY = {
	title: 'Mark return filed',
	description:
		'Use this for one return that was filed on its own. Enter the receipt ID or confirmation number IRIS gave the filing. A filed return can no longer be changed here; later changes are filed as a correction.',
	confirmLabel: 'Mark filed',
} as const;

export class TaxYearList {
	readonly #params = new SearchParams(taxYearSearchSchema);
	readonly #today = new Date();

	readonly yearOptions = taxYearOptions(this.#today);
	readonly year = $derived(
		selectedTaxYear(this.#params.current.year, this.#today)
	);

	readonly controls = new AdminListControls(this.#params, {
		sortOptions: TAX_YEAR_SORT_OPTIONS,
		filterKeys: TAX_YEAR_FILTER_KEYS,
		filterFields: () => [
			adminFilter({
				id: 'status',
				label: 'Filing',
				options: TAX_FILING_STATUS_OPTIONS,
				values: this.#params.current.status,
				onChange: (status) => void this.#params.update({ status }),
			}),
			adminFilter({
				id: 'kind',
				label: 'Return',
				options: INFORMATION_RETURN_OPTIONS,
				values: this.#params.current.kind,
				onChange: (kind) => void this.#params.update({ kind }),
			}),
			adminFilter({
				id: 'delivery',
				label: 'Recipient copy',
				options: TAX_COPY_DELIVERY_OPTIONS,
				values: this.#params.current.delivery,
				onChange: (delivery) => void this.#params.update({ delivery }),
			}),
		],
	});
	readonly yearQuery = createQuery(() => adminTaxYearQueryOptions(this.year));
	readonly #update = createMutation(() => updateTaxFilingMutationOptions());
	readonly #correct = createMutation(() => fileTaxCorrectionMutationOptions());
	readonly #amend = createMutation(() =>
		amendTaxFilingReferenceMutationOptions()
	);
	readonly #retake = createMutation(() => retakeTaxYearFormMutationOptions());
	readonly #invalidate = createMutation(() =>
		invalidateTaxProfileMutationOptions()
	);
	readonly #copy = createMutation(() => adminTaxRecipientCopyMutationOptions());
	readonly #downloads = new PendingDownloads();

	readonly #allRecipients: readonly TaxYearRecipient[] = $derived.by(
		() => this.yearQuery.data?.recipients ?? []
	);
	readonly #recipientsById = $derived.by(
		() =>
			new Map(
				this.#allRecipients.map((recipient) => [
					recipient.organizationId,
					recipient,
				])
			)
	);
	readonly closed = $derived(
		this.yearQuery.data !== undefined && taxYearClosed(this.yearQuery.data)
	);
	readonly recipients: readonly TaxYearRecipient[] = $derived.by(() =>
		sortRows(
			this.#allRecipients.filter(
				(recipient) =>
					matchesSearch(this.controls.search.value, [
						recipient.organizationId,
						recipient.legalName ?? '',
						recipient.filingReference ?? '',
					]) &&
					matchesFilter(this.#params.current.status, recipient.filingStatus) &&
					matchesFilter(
						this.#params.current.kind,
						recipient.informationReturn
					) &&
					matchesFilter(
						this.#params.current.delivery,
						taxCopyDelivery(recipient)
					)
			),
			this.controls.sort ?? TAX_YEAR_DEFAULT_SORT,
			TAX_YEAR_SORT_ACCESSORS
		)
	);

	readonly headerActions: HeaderAction[] = $derived.by(() => [
		{
			id: 'files',
			kind: 'primary',
			label: 'Year files',
			icon: FileSpreadsheet,
			onSelect: this.openFiles,
			disabled: this.yearQuery.data === undefined,
		},
	]);

	chooseYear = (year: string): void => {
		void this.#params.update({ year });
	};

	openFiles = (): void => {
		void modals.open(TaxYearFilesModal, { year: this.year });
	};

	recipientActions = (recipient: TaxYearRecipient): ResourceRowAction[] => {
		const reportable = recipient.informationReturn !== InformationReturn.None;
		const filed = taxFilingRecorded(recipient);
		const ready = taxReturnReady(recipient);
		return [
			{
				icon: FileArrowDown,
				label: 'Download recipient copy',
				onSelect: () => this.downloadCopy(recipient),
				visible: recipient.closed && reportable,
			},
			...TAX_RETURN_KINDS.map((kind) => ({
				icon: FileSpreadsheet,
				label: `Report on ${INFORMATION_RETURN_LABEL[kind]}`,
				onSelect: () => this.changeReturn(recipient, kind),
				visible: ready && recipient.informationReturn !== kind,
			})),
			{
				icon: FileCheck,
				label: 'Mark filed',
				onSelect: () => this.markFiled(recipient),
				visible: recipient.closed && ready,
			},
			{
				icon: FilePen,
				label: 'File correction',
				onSelect: () => this.fileCorrection(recipient),
				visible: filed,
			},
			{
				icon: Hash,
				label: 'Amend receipt ID',
				onSelect: () => this.amendReference(recipient),
				visible: filed,
			},
			{
				icon: History,
				label: 'Filing history',
				onSelect: () => this.openHistory(recipient),
				visible: recipient.filings.length > 0,
			},
			{
				icon: Files,
				label: 'Tax forms on file',
				onSelect: () => this.openForms(recipient),
			},
			{
				icon: RefreshCw,
				label: 'Take over new tax form',
				onSelect: () => this.retake(recipient),
				visible: !filed,
			},
			{
				icon: Ban,
				label: 'Mark tax form invalid',
				onSelect: () => this.invalidate(recipient),
				destructive: true,
			},
			{
				icon: Copy,
				label: 'Copy organization ID',
				onSelect: () => copyId(recipient.organizationId),
			},
		];
	};

	recipientRowActions = (organizationId: string): ResourceRowAction[] => {
		const recipient = this.#recipientsById.get(organizationId);
		return recipient ? this.recipientActions(recipient) : [];
	};

	downloadCopy = (recipient: TaxYearRecipient): void => {
		const { year } = this;
		const { organizationId } = recipient;
		void this.#downloads.run(organizationId, async () => {
			const { data, filename } = await this.#copy.mutateAsync({
				year,
				organizationId,
			});
			downloadFile(data, filename);
		});
	};

	changeReturn = (recipient: TaxYearRecipient, kind: TaxReturnKind): void => {
		const { year } = this;
		void confirm({
			title: `Report on ${INFORMATION_RETURN_LABEL[kind]}`,
			text: `${taxRecipientName(recipient)} is reported on ${INFORMATION_RETURN_LABEL[kind]} for ${year}. The export files of the year change with it.`,
			confirmLabel: 'Change return',
			action: () =>
				this.#update.mutateAsync({
					year,
					organizationId: recipient.organizationId,
					body: { informationReturn: kind },
				}),
		});
	};

	markFiled = (recipient: TaxYearRecipient): void => {
		const { year } = this;
		void modals.open(AdminReasonModal, {
			...MARK_FILED_COPY,
			label: 'IRIS receipt ID',
			placeholder: 'Receipt ID or confirmation number',
			maxLength: TAX_PROFILE_LIMITS.FILING_REFERENCE,
			onSubmit: (filingReference: string) =>
				this.#update.mutateAsync({
					year,
					organizationId: recipient.organizationId,
					body: { filingStatus: TaxFilingStatus.Filed, filingReference },
				}),
		});
	};

	fileCorrection = (recipient: TaxYearRecipient): void => {
		const { year } = this;
		void modals.open(TaxCorrectionModal, {
			year,
			recipient,
			onFile: (body) =>
				this.#correct.mutateAsync({
					year,
					organizationId: recipient.organizationId,
					body,
				}),
		});
	};

	amendReference = (recipient: TaxYearRecipient): void => {
		const { year } = this;
		void modals.open(TaxReferenceModal, {
			year,
			recipient,
			onAmend: (body) =>
				this.#amend.mutateAsync({
					year,
					organizationId: recipient.organizationId,
					body,
				}),
		});
	};

	openHistory = (recipient: TaxYearRecipient): void => {
		void modals.open(TaxFilingHistoryModal, { year: this.year, recipient });
	};

	openForms = (recipient: TaxYearRecipient): void => {
		void modals.open(TaxFormsModal, { recipient });
	};

	retake = (recipient: TaxYearRecipient): void => {
		const { year } = this;
		void confirm({
			title: 'Take over new tax form',
			text: `The tax form ${taxRecipientName(recipient)} has on file now replaces the form data stored for ${year}. A year that holds a Form W-9 keeps it unless the new form is a Form W-9. Once the return is filed, a new form is taken over with a correction.`,
			confirmLabel: 'Take over form',
			action: () =>
				this.#retake.mutateAsync({
					year,
					organizationId: recipient.organizationId,
				}),
		});
	};

	invalidate = (recipient: TaxYearRecipient): void => {
		void confirm({
			title: 'Mark tax form invalid',
			text: `${taxRecipientName(recipient)} has to sign a new tax form. Earnings past the yearly reporting threshold wait until a valid form is on file.`,
			confirmLabel: 'Mark invalid',
			tone: ConfirmTone.Danger,
			action: () => this.#invalidate.mutateAsync(recipient.organizationId),
		});
	};
}
