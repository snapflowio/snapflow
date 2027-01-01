/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { SanctionsCase } from '@snapflow/api-client';
import { SANCTIONS_DECISION_NOTE_MAX_LENGTH } from '@snapflow/schemas/billing/constants/compliance-text.constants';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	adminAllSanctionsCasesQueryOptions,
	buildSanctionsSafeBatchMutationOptions,
	decideSanctionsCaseMutationOptions,
	licenseSanctionsCaseMutationOptions,
	rejectSanctionsAppealMutationOptions,
	SanctionsCaseDecision,
	SanctionsSafeBatch,
} from '#lib/api/admin/sanctions-cases.ts';
import { sortRows } from '#lib/components/resource/resource-list.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import {
	type ConfirmCopy,
	ConfirmTone,
	confirm,
} from '#lib/components/ui/modal/confirm.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import SanctionsLicenceModal from '#lib/features/admin/components/sanctions/sanctions-licence-modal.svelte';
import AdminReasonModal from '#lib/features/admin/components/shared/admin-reason-modal.svelte';
import { downloadJson } from '#lib/features/admin/lib/json-download.ts';
import { adminFilter } from '#lib/features/admin/lib/lists/admin-filters.ts';
import {
	copyId,
	matchesFilter,
} from '#lib/features/admin/lib/lists/admin-list.ts';
import {
	appealRejectable,
	decisionAllowed,
	depositReleaseAvailable,
	licenceAllowed,
	releaseBatchAvailable,
	SAFE_BATCH_FILE_PREFIX,
	SANCTIONS_CASE_APPEAL_OPTIONS,
	SANCTIONS_CASE_FILTER_KEYS,
	SANCTIONS_CASE_SIDE_OPTIONS,
	SANCTIONS_CASE_SORT_ACCESSORS,
	SANCTIONS_CASE_SORT_OPTIONS,
	SANCTIONS_CASE_STATUS_OPTIONS,
	SANCTIONS_CASE_STRENGTH_OPTIONS,
	sanctionsCaseAppeal,
	sanctionsCaseSearchFields,
	sanctionsCasesSearchSchema,
	sanctionsDecisionCopy,
	transferBatchAvailable,
} from '#lib/features/admin/lib/lists/sanctions-cases-list.ts';
import { AdminListControls } from '#lib/features/admin/state/admin-list-controls.svelte.ts';
import { OpenRowParam } from '#lib/routing/open-row-param.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { matchesSearch } from '#lib/utils/text.ts';
import BadgeCheck from '~icons/keyline-icons/badge-check-two-tone';
import CircleCheck from '~icons/keyline-icons/circle-check-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import FileArrowDown from '~icons/keyline-icons/file-arrow-down-two-tone';
import MessageSquareX from '~icons/keyline-icons/message-square-x-two-tone';
import ShieldX from '~icons/keyline-icons/shield-x-two-tone';
import Undo from '~icons/keyline-icons/undo-two-tone';

const NOTE_LABEL = 'Note';
const NOTE_PLACEHOLDER = 'What the review found, kept with the case';

const BUILD_COPY = {
	[SanctionsSafeBatch.Transfer]: {
		title: 'Move blocked property',
		text: 'This builds the Safe batch that moves the blocked earnings of this case from the treasury to the Blocked Property Safe. The same file is returned until the batch is recorded as executed or discarded. Sign it in the Safe app, then record the transaction on the case.',
		confirmLabel: 'Download batch',
	},
	[SanctionsSafeBatch.Release]: {
		title: 'Release blocked property',
		text: 'This builds the Safe batch that pays the blocked earnings from the Blocked Property Safe back to the host. The same file is returned until the batch is recorded as executed or discarded. Sign it in the Safe app, then record the transaction on the case.',
		confirmLabel: 'Download batch',
	},
	[SanctionsSafeBatch.DepositRelease]: {
		title: 'Allow deposits again',
		text: 'This builds the Safe batch that allows deposits again for every address of this organization that is denied on-chain. Sign it in the Safe app.',
		confirmLabel: 'Download batch',
	},
} as const satisfies Record<SanctionsSafeBatch, ConfirmCopy>;

const REJECT_APPEAL_COPY = {
	title: 'Reject appeal',
	text: 'The appeal is answered as rejected and the case stays as it is. The organization can send a new appeal afterwards.',
	confirmLabel: 'Reject appeal',
} as const satisfies ConfirmCopy;

export class SanctionsCasesList {
	readonly #params = new SearchParams(sanctionsCasesSearchSchema);

	readonly controls = new AdminListControls(this.#params, {
		sortOptions: SANCTIONS_CASE_SORT_OPTIONS,
		filterKeys: SANCTIONS_CASE_FILTER_KEYS,
		filterFields: () => [
			adminFilter({
				id: 'status',
				label: 'Status',
				options: SANCTIONS_CASE_STATUS_OPTIONS,
				values: this.#params.current.status,
				onChange: (status) => void this.#params.update({ status }),
			}),
			adminFilter({
				id: 'side',
				label: 'Side',
				options: SANCTIONS_CASE_SIDE_OPTIONS,
				values: this.#params.current.side,
				onChange: (side) => void this.#params.update({ side }),
			}),
			adminFilter({
				id: 'strength',
				label: 'Strength',
				options: SANCTIONS_CASE_STRENGTH_OPTIONS,
				values: this.#params.current.strength,
				onChange: (strength) => void this.#params.update({ strength }),
			}),
			adminFilter({
				id: 'appeal',
				label: 'Appeal',
				options: SANCTIONS_CASE_APPEAL_OPTIONS,
				values: this.#params.current.appeal,
				onChange: (appeal) => void this.#params.update({ appeal }),
			}),
		],
	});
	readonly casesQuery = createQuery(() => adminAllSanctionsCasesQueryOptions());
	readonly #decide = createMutation(() => decideSanctionsCaseMutationOptions());
	readonly #license = createMutation(() =>
		licenseSanctionsCaseMutationOptions()
	);
	readonly #rejectAppeal = createMutation(() =>
		rejectSanctionsAppealMutationOptions()
	);
	readonly #build = createMutation(() =>
		buildSanctionsSafeBatchMutationOptions()
	);

	readonly #allCases: readonly SanctionsCase[] = $derived.by(
		() => this.casesQuery.data ?? []
	);
	readonly #casesById = $derived.by(
		() => new Map(this.#allCases.map((found) => [found.id, found]))
	);
	readonly cases: readonly SanctionsCase[] = $derived.by(() =>
		sortRows(
			this.#allCases.filter(
				(found) =>
					matchesSearch(
						this.controls.search.value,
						sanctionsCaseSearchFields(found)
					) &&
					matchesFilter(this.#params.current.status, found.status) &&
					matchesFilter(this.#params.current.side, found.side) &&
					matchesFilter(this.#params.current.strength, found.strength) &&
					matchesFilter(this.#params.current.appeal, sanctionsCaseAppeal(found))
			),
			this.controls.sort ?? null,
			SANCTIONS_CASE_SORT_ACCESSORS
		)
	);

	readonly panel = new OpenRowParam(
		() => this.cases,
		(found) => found.id
	);

	caseActions = (found: SanctionsCase): ResourceRowAction[] => [
		{
			icon: ShieldX,
			label: 'Confirm match',
			onSelect: () => this.decide(found, SanctionsCaseDecision.Confirm),
			visible: decisionAllowed(SanctionsCaseDecision.Confirm, found),
		},
		{
			icon: CircleCheck,
			label: 'Clear',
			onSelect: () => this.decide(found, SanctionsCaseDecision.Clear),
			visible: decisionAllowed(SanctionsCaseDecision.Clear, found),
		},
		{
			icon: Undo,
			label: 'Confirm delisting',
			onSelect: () => this.decide(found, SanctionsCaseDecision.Delist),
			visible: decisionAllowed(SanctionsCaseDecision.Delist, found),
		},
		{
			icon: BadgeCheck,
			label: 'Record licence',
			onSelect: () => this.license(found),
			visible: licenceAllowed(found),
		},
		{
			icon: MessageSquareX,
			label: 'Reject appeal',
			onSelect: () => this.rejectAppeal(found),
			visible: appealRejectable(found),
		},
		{
			icon: FileArrowDown,
			label: 'Download transfer batch',
			onSelect: () => this.build(found, SanctionsSafeBatch.Transfer),
			visible: transferBatchAvailable(found),
		},
		{
			icon: FileArrowDown,
			label: 'Download release batch',
			onSelect: () => this.build(found, SanctionsSafeBatch.Release),
			visible: releaseBatchAvailable(found),
		},
		{
			icon: FileArrowDown,
			label: 'Download deposit release batch',
			onSelect: () => this.build(found, SanctionsSafeBatch.DepositRelease),
			visible: depositReleaseAvailable(found),
		},
		{
			icon: Copy,
			label: 'Copy organization ID',
			onSelect: () => {
				if (found.organizationId !== null) copyId(found.organizationId);
			},
			visible: found.organizationId !== null,
		},
	];

	caseRowActions = (caseId: string): ResourceRowAction[] => {
		const found = this.#casesById.get(caseId);
		return found ? this.caseActions(found) : [];
	};

	decide = (found: SanctionsCase, decision: SanctionsCaseDecision): void => {
		void modals.open(AdminReasonModal, {
			...sanctionsDecisionCopy(decision, found),
			label: NOTE_LABEL,
			placeholder: NOTE_PLACEHOLDER,
			maxLength: SANCTIONS_DECISION_NOTE_MAX_LENGTH,
			onSubmit: (note: string) =>
				this.#decide.mutateAsync({
					caseId: found.id,
					decision,
					body: { note, reviewedStatus: found.status },
				}),
		});
	};

	license = (found: SanctionsCase): void => {
		void modals.open(SanctionsLicenceModal, {
			onSubmit: (body) =>
				this.#license.mutateAsync({
					caseId: found.id,
					body: { ...body, reviewedStatus: found.status },
				}),
		});
	};

	rejectAppeal = (found: SanctionsCase): void => {
		void confirm({
			...REJECT_APPEAL_COPY,
			tone: ConfirmTone.Danger,
			action: () => this.#rejectAppeal.mutateAsync(found.id),
		});
	};

	build = (found: SanctionsCase, batch: SanctionsSafeBatch): void => {
		void confirm({
			...BUILD_COPY[batch],
			tone: ConfirmTone.Default,
			action: async () => {
				const built = await this.#build.mutateAsync({
					caseId: found.id,
					batch,
				});
				downloadJson(built, `${SAFE_BATCH_FILE_PREFIX[batch]}-${found.id}`);
			},
		});
	};
}
