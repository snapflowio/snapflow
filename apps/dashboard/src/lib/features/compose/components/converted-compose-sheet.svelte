<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
interface ConvertedComposeSheetProps {
	config: string;
}

const TITLE = 'Converted Compose file';
</script>

<script lang="ts">
import CodeEditor from '#lib/components/code-editor/code-editor.svelte';
import { CodeEditorLanguage } from '#lib/components/code-editor/code-editor.svelte.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';

let { config }: ConvertedComposeSheetProps = $props();
</script>

<ModalHeader>{TITLE}</ModalHeader>
<ModalBody class="overflow-hidden">
	<p class="text-pretty text-(--text-muted) text-sm">
		The file the last deployment ran, with its variables filled in. Values of
		environment variables are hidden.
	</p>
	<CodeEditor
		value={config}
		language={CodeEditorLanguage.Yaml}
		ariaLabel={TITLE}
		readOnly
		class="min-h-0 flex-1"
	/>
</ModalBody>
<ModalFooter cancelLabel="Close" />
