<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { TaxYearRecipient } from '@snapflow/api-client';

const DESCRIPTION =
	'Everything recorded for this return, oldest first. A recorded filing never changes: a correction and an amended receipt ID are each a new entry that points at the one before. The last entry is what the IRS holds now.';

interface TaxFilingHistoryModalProps {
	year: number;
	recipient: TaxYearRecipient;
}
</script>

<script lang="ts">
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import TaxFilingHistory from '#lib/features/admin/components/tax/tax-filing-history.svelte';
import { taxRecipientName } from '#lib/features/admin/lib/lists/tax-year-list.ts';

let { year, recipient }: TaxFilingHistoryModalProps = $props();
</script>

<ModalHeader>
	Filing history of {taxRecipientName(recipient)}, {year}
</ModalHeader>
<ModalBody>
	<p class="wrap-break-word text-(--text-muted) text-sm">{DESCRIPTION}</p>
	<TaxFilingHistory filings={recipient.filings} />
</ModalBody>
