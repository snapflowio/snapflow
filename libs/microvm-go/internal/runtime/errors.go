// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package runtime

import "fmt"

const (
	operationAdmitAssignment = "admit assignment"
	operationApplyEgress     = "apply egress policy"
	operationApplyTemplate   = "apply template"
	operationAssignGPUs      = "assign GPUs"
	operationAttachNetwork   = "attach network"
	operationBackUpVolumes   = "back up volumes"
	operationBoot            = "boot"
	operationCheckBootAsset  = "check boot asset"
	operationCheckHypervisor = "check hypervisor"
	operationCheckPlatform   = "check platform"
	operationCreate          = "create"
	operationDialPort        = "dial port"
	operationExportImage     = "export image"
	operationFork            = "fork"
	operationGuestService    = "resolve guest service"
	operationPause           = "pause"
	operationPlatformBundle  = "prepare platform bundle"
	operationReadBuilder     = "read builder"
	operationReadInstance    = "read instance"
	operationResize          = "resize"
	operationRestore         = "restore"
	operationResume          = "resume"
	operationSampleAbuse     = "sample abuse"
	operationSampleUsage     = "sample usage"
	operationSnapshotMemory  = "snapshot memory"
	operationStandby         = "standby"
	operationStart           = "start"
	operationStop            = "stop"
	operationUpdateNetwork   = "update network"
	operationValidateShape   = "validate resource shape"
)

func annotate(message string, err error) error {
	if err == nil {
		return nil
	}
	return fmt.Errorf("%s: %w", message, err)
}
