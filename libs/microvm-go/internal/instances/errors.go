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

package instances

import "fmt"

const (
	operationApplyEgress      = "apply egress policy"
	operationApplyTemplate    = "apply template"
	operationAttachNetwork    = "attach network"
	operationBoot             = "boot"
	operationCreate           = "create"
	operationDialPort         = "dial port"
	operationExportImage      = "export image"
	operationGuestService     = "resolve guest service"
	operationPause            = "pause"
	operationArchiveVolume    = "archive volume"
	operationExec             = "run command"
	operationExtractVolume    = "restore volume"
	operationReadBuilder      = "read builder"
	operationReadInstance     = "read instance"
	operationResize           = "resize"
	operationResume           = "resume"
	operationRestartContainer = "restart container"
	operationSampleAbuse      = "sample abuse"
	operationSamplePod        = "sample pod"
	operationSampleUsage      = "sample usage"
	operationStart            = "start"
	operationStop             = "stop"
	operationStreamLogs       = "stream logs"
	operationUpdateNetwork    = "update network"
	operationSetEnvironments  = "set environments"
)

func annotate(message string, err error) error {
	if err == nil {
		return nil
	}
	return fmt.Errorf("%s: %w", message, err)
}
