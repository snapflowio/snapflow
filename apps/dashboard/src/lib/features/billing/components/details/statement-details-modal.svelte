<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { formatStatementMonth } from '#lib/features/billing/lib/usage/format.ts';
import StatementDetails from './statement-details.svelte';

interface StatementDetailsModalProps {
	month: string;
}

let { month }: StatementDetailsModalProps = $props();
</script>

<ModalHeader>{formatStatementMonth(month)}</ModalHeader>
<ModalBody>
	<StatementDetails {month} />
</ModalBody>
