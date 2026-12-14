/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { activepieces } from '../catalog/activepieces/manifest';
import { actualBudget } from '../catalog/actual-budget/manifest';
import { anythingllm } from '../catalog/anythingllm/manifest';
import { audiobookshelf } from '../catalog/audiobookshelf/manifest';
import { changedetection } from '../catalog/changedetection/manifest';
import { codeServer } from '../catalog/code-server/manifest';
import { factorio } from '../catalog/factorio/manifest';
import { forgejo } from '../catalog/forgejo/manifest';
import { grafana } from '../catalog/grafana/manifest';
import { healthchecks } from '../catalog/healthchecks/manifest';
import { jellyfin } from '../catalog/jellyfin/manifest';
import { jupyter } from '../catalog/jupyter/manifest';
import { langflow } from '../catalog/langflow/manifest';
import { libretranslate } from '../catalog/libretranslate/manifest';
import { mailpit } from '../catalog/mailpit/manifest';
import { mariadb } from '../catalog/mariadb/manifest';
import { meilisearch } from '../catalog/meilisearch/manifest';
import { memos } from '../catalog/memos/manifest';
import { minecraftBedrock } from '../catalog/minecraft-bedrock/manifest';
import { minecraftJava } from '../catalog/minecraft-java/manifest';
import { navidrome } from '../catalog/navidrome/manifest';
import { nextcloud } from '../catalog/nextcloud/manifest';
import { ntfy } from '../catalog/ntfy/manifest';
import { ollamaOpenWebui } from '../catalog/ollama-open-webui/manifest';
import { openWebui } from '../catalog/open-webui/manifest';
import { palworld } from '../catalog/palworld/manifest';
import { paperlessNgx } from '../catalog/paperless-ngx/manifest';
import { pgadmin } from '../catalog/pgadmin/manifest';
import { pocketbase } from '../catalog/pocketbase/manifest';
import { postgres } from '../catalog/postgres/manifest';
import { qdrant } from '../catalog/qdrant/manifest';
import { rustfs } from '../catalog/rustfs/manifest';
import { searxng } from '../catalog/searxng/manifest';
import { terraria } from '../catalog/terraria/manifest';
import { trilium } from '../catalog/trilium/manifest';
import { umami } from '../catalog/umami/manifest';
import { uptimeKuma } from '../catalog/uptime-kuma/manifest';
import { valheim } from '../catalog/valheim/manifest';
import { valkey } from '../catalog/valkey/manifest';
import { vaultwarden } from '../catalog/vaultwarden/manifest';
import { vikunja } from '../catalog/vikunja/manifest';
import type { TemplateSource } from './template-definition.types';

export {
	defineTemplate,
	parseTemplateCatalog,
} from './define-template';
export type {
	TemplateDefinition,
	TemplateExposureDefinition,
	TemplateSource,
} from './template-definition.types';

export const templateSources: readonly TemplateSource[] = [
	activepieces,
	actualBudget,
	anythingllm,
	audiobookshelf,
	changedetection,
	codeServer,
	factorio,
	forgejo,
	grafana,
	healthchecks,
	jellyfin,
	jupyter,
	langflow,
	libretranslate,
	mailpit,
	mariadb,
	meilisearch,
	memos,
	minecraftBedrock,
	minecraftJava,
	navidrome,
	nextcloud,
	ntfy,
	ollamaOpenWebui,
	openWebui,
	palworld,
	paperlessNgx,
	pgadmin,
	pocketbase,
	postgres,
	qdrant,
	rustfs,
	searxng,
	terraria,
	trilium,
	umami,
	uptimeKuma,
	valheim,
	valkey,
	vaultwarden,
	vikunja,
];
