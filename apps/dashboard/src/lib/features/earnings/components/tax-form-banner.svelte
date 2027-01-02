<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const TAX_FORM_DESCRIPTION =
	'Snapflow holds payouts until you send a tax form. Your earnings keep adding up and are paid once the form is in.';
</script>

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import { Path } from '#lib/routing/paths.ts';
import { resolve } from '$app/paths';
import ArrowRight from '~icons/keyline-icons/arrow-right-two-tone';
</script>

{#snippet taxFormAction()}
	<Chip
		variant="primary"
		size="compact"
		rightIcon={ArrowRight}
		href={resolve(Path.HOST_TAX)}
	>
		Send tax form
	</Chip>
{/snippet}

<Notice
	tone="warning"
	title="Payouts held: tax form needed"
	description={TAX_FORM_DESCRIPTION}
	action={taxFormAction}
/>
