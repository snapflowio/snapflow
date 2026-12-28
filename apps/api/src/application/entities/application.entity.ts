/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { PrimaryKeyProp, type Rel } from '@mikro-orm/core';
import {
	Check,
	Entity,
	OneToOne,
	Property,
} from '@mikro-orm/decorators/legacy';
import { APPLICATION_DEFAULTS } from '@snapflow/schemas/application/constants/application.constants';
import { ApplicationSourceType } from '@snapflow/schemas/application/enums/application-source-type.enum';
import { BuildType } from '@snapflow/schemas/application/enums/build-type.enum';
import { DOMAIN_DEFAULTS } from '@snapflow/schemas/domain/constants/domain.constants';
import { CancelPreviousDeployments } from '@snapflow/schemas/service/enums/cancel-previous-deployments.enum';
import { TriggerType } from '@snapflow/schemas/service/enums/trigger-type.enum';
import { GitSourcedService } from '../../git-source/entities/git-sourced-service.entity';
import {
	booleanColumn,
	integerColumn,
	nullableColumn,
	textArrayColumn,
	textColumn,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Service } from '../../service/entities/service.entity';

@Entity({ tableName: 'application' })
@Check({
	name: 'CHK_application_source_type',
	expression: `"sourceType" in (${sqlValueList(ApplicationSourceType)})`,
})
@Check({
	name: 'CHK_application_build_type',
	expression: `"buildType" in (${sqlValueList(BuildType)})`,
})
@Check({
	name: 'CHK_application_trigger_type',
	expression: `"triggerType" in (${sqlValueList(TriggerType)})`,
})
@Check({
	name: 'CHK_application_cancel_previous_deployments',
	expression: `"cancelPreviousDeployments" in (${sqlValueList(CancelPreviousDeployments)})`,
})
export class Application extends GitSourcedService {
	[PrimaryKeyProp]?: 'service';

	@OneToOne({
		entity: () => Service,
		primary: true,
		owner: true,
		joinColumn: 'serviceId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_application_service',
	})
	service: Rel<Service>;

	@Property({
		...varcharColumn('sourceType'),
		default: ApplicationSourceType.GITHUB,
	})
	sourceType: ApplicationSourceType = ApplicationSourceType.GITHUB;

	@Property({
		...textColumn('buildPath'),
		default: APPLICATION_DEFAULTS.BUILD_PATH,
	})
	buildPath: string = APPLICATION_DEFAULTS.BUILD_PATH;

	@Property({
		...textColumn('gitlabBuildPath'),
		default: APPLICATION_DEFAULTS.BUILD_PATH,
	})
	gitlabBuildPath: string = APPLICATION_DEFAULTS.BUILD_PATH;

	@Property({
		...textColumn('bitbucketBuildPath'),
		default: APPLICATION_DEFAULTS.BUILD_PATH,
	})
	bitbucketBuildPath: string = APPLICATION_DEFAULTS.BUILD_PATH;

	@Property({
		...textColumn('giteaBuildPath'),
		default: APPLICATION_DEFAULTS.BUILD_PATH,
	})
	giteaBuildPath: string = APPLICATION_DEFAULTS.BUILD_PATH;

	@Property(nullableColumn(textColumn('customGitBuildPath')))
	customGitBuildPath: string | null = null;

	@Property(nullableColumn(textColumn('dockerImage')))
	dockerImage: string | null = null;

	@Property(nullableColumn(textColumn('registryUsername')))
	registryUsername: string | null = null;

	@Property(nullableColumn(textColumn('encryptedRegistryPassword')))
	encryptedRegistryPassword: string | null = null;

	@Property(nullableColumn(textColumn('registryUrl')))
	registryUrl: string | null = null;

	@Property(nullableColumn(textColumn('dockerfileContent')))
	dockerfileContent: string | null = null;

	@Property(nullableColumn(varcharColumn('dropArchiveHash')))
	dropArchiveHash: string | null = null;

	@Property(nullableColumn(textColumn('dropBuildPath')))
	dropBuildPath: string | null = null;

	@Property({ ...varcharColumn('buildType'), default: BuildType.RAILPACK })
	buildType: BuildType = BuildType.RAILPACK;

	@Property({
		...textColumn('dockerfile'),
		nullable: true,
		default: APPLICATION_DEFAULTS.DOCKERFILE,
	})
	dockerfile: string | null = APPLICATION_DEFAULTS.DOCKERFILE;

	@Property(nullableColumn(textColumn('dockerContextPath')))
	dockerContextPath: string | null = null;

	@Property(nullableColumn(textColumn('dockerBuildStage')))
	dockerBuildStage: string | null = null;

	@Property(nullableColumn(textColumn('publishDirectory')))
	publishDirectory: string | null = null;

	@Property({ ...booleanColumn('isStaticSpa'), default: false })
	isStaticSpa = false;

	@Property(nullableColumn(textColumn('encryptedBuildArgs')))
	encryptedBuildArgs: string | null = null;

	@Property(nullableColumn(textColumn('encryptedBuildSecrets')))
	encryptedBuildSecrets: string | null = null;

	@Property({ ...booleanColumn('createEnvFile'), default: false })
	createEnvFile = false;

	@Property({ ...booleanColumn('cleanCache'), default: false })
	cleanCache = false;

	@Property({ ...booleanColumn('isPreviewDeploymentsActive'), default: false })
	isPreviewDeploymentsActive = false;

	@Property(nullableColumn(textColumn('encryptedPreviewEnv')))
	encryptedPreviewEnv: string | null = null;

	@Property(nullableColumn(textColumn('encryptedPreviewBuildArgs')))
	encryptedPreviewBuildArgs: string | null = null;

	@Property(nullableColumn(textColumn('encryptedPreviewBuildSecrets')))
	encryptedPreviewBuildSecrets: string | null = null;

	@Property(nullableColumn(textArrayColumn('previewLabels')))
	previewLabels: string[] | null = null;

	@Property({
		...integerColumn('previewPort'),
		default: APPLICATION_DEFAULTS.PREVIEW_PORT,
	})
	previewPort: number = APPLICATION_DEFAULTS.PREVIEW_PORT;

	@Property({
		...textColumn('previewPath'),
		default: APPLICATION_DEFAULTS.PREVIEW_PATH,
	})
	previewPath: string = APPLICATION_DEFAULTS.PREVIEW_PATH;

	@Property({
		...booleanColumn('previewHttps'),
		default: DOMAIN_DEFAULTS.HTTPS,
	})
	previewHttps: boolean = DOMAIN_DEFAULTS.HTTPS;

	@Property({
		...integerColumn('previewLimit'),
		default: APPLICATION_DEFAULTS.PREVIEW_LIMIT,
	})
	previewLimit: number = APPLICATION_DEFAULTS.PREVIEW_LIMIT;

	@Property({
		...booleanColumn('previewRequireCollaboratorPermissions'),
		default: true,
	})
	previewRequireCollaboratorPermissions = true;

	@Property({
		...booleanColumn('previewJoinsEnvironmentNetwork'),
		default: false,
	})
	previewJoinsEnvironmentNetwork = false;

	@Property({ ...booleanColumn('rollbackActive'), default: false })
	rollbackActive = false;
}
