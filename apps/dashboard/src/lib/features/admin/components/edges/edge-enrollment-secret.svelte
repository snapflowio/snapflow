<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { EdgeEnrollmentSecret } from '@snapflow/api-client';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import SecretReveal from '#lib/components/ui/clipboard/secret-reveal.svelte';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import { formatDateTime } from '#lib/utils/format.ts';

interface EdgeEnrollmentSecretProps {
	secret: EdgeEnrollmentSecret;
}

let { secret }: EdgeEnrollmentSecretProps = $props();
</script>

<ModalField label="Enrollment secret">
	<SecretReveal value={secret.enrollmentSecret} />
</ModalField>
<KeyValueList framed={false}>
	<KeyValueRow
		align="end"
		label="Edge ID"
		value={secret.edgeId}
		mono
		copy={secret.edgeId}
	/>
	<KeyValueRow
		align="end"
		label="Expires"
		value={formatDateTime(secret.enrollmentSecretExpiresAt)}
	/>
</KeyValueList>
