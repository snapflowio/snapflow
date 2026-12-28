/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the 'License');
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an 'AS IS' BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import * as z from 'zod';
import { contract } from '../../common/utils/contract.util';

export enum ServiceConfigurationField {
	SOURCE_TYPE = 'sourceType',
	DOCKER_IMAGE = 'dockerImage',
	REGISTRY_URL = 'registryUrl',
	REGISTRY_USERNAME = 'registryUsername',
	REGISTRY_PASSWORD = 'registryPassword',
	GIT_PROVIDER = 'gitProvider',
	GIT_REPOSITORY = 'gitRepository',
	GIT_URL = 'gitUrl',
	GIT_SSH_KEY = 'gitSshKey',
	GIT_BRANCH = 'gitBranch',
	GIT_SUBMODULES = 'gitSubmodules',
	GIT_LFS = 'gitLfs',
	DOCKERFILE_CONTENT = 'dockerfileContent',
	DROP_ARCHIVE = 'dropArchive',
	COMPOSE_FILE = 'composeFile',
	COMPOSE_PATH = 'composePath',
	PATCHES = 'patches',
	BUILD_TYPE = 'buildType',
	BUILD_PATH = 'buildPath',
	DOCKERFILE_PATH = 'dockerfilePath',
	DOCKER_CONTEXT_PATH = 'dockerContextPath',
	DOCKER_BUILD_STAGE = 'dockerBuildStage',
	PUBLISH_DIRECTORY = 'publishDirectory',
	STATIC_SPA = 'staticSpa',
	CREATE_ENV_FILE = 'createEnvFile',
	BUILD_ARGS = 'buildArgs',
	BUILD_SECRETS = 'buildSecrets',
	PRE_DEPLOY_COMMAND = 'preDeployCommand',
	POST_DEPLOY_COMMAND = 'postDeployCommand',
	COMMAND = 'command',
	ARGS = 'args',
	ENV = 'env',
	MOUNTS = 'mounts',
	HEALTH_CHECK = 'healthCheck',
	RESTART_POLICY = 'restartPolicy',
	STOP_GRACE_PERIOD_SECONDS = 'stopGracePeriodSeconds',
	SHM_SIZE_BYTES = 'shmSizeBytes',
	ULIMITS = 'ulimits',
	CPU = 'cpu',
	CPU_CLASS = 'cpuClass',
	MEMORY_GIB = 'memoryGiB',
	DISK_GIB = 'diskGiB',
	GPU = 'gpu',
	GPU_TYPE = 'gpuType',
	INTERRUPTIBLE = 'interruptible',
	REPLICAS = 'replicas',
	DEPLOY_TARGET = 'deployTarget',
	MACHINE_ID = 'machineId',
}

export const serviceConfigurationFieldSchema = contract(
	'ServiceConfigurationField',
	z.enum(ServiceConfigurationField).meta({
		description: 'Part of the service configuration a deployment applies',
	})
);
