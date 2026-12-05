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

import (
	"context"
	"fmt"
	"net/http"
	"path/filepath"
	"strings"

	"github.com/snapflowio/microvm-go/internal/cloudhypervisor"
	mvmerrors "github.com/snapflowio/microvm-go/internal/errors"
	"github.com/snapflowio/microvm-go/internal/state"
)

const hypervisorUnavailableCode = "MICROVM_HYPERVISOR_UNAVAILABLE"

func (b *Backend) PrepareHypervisor(ctx context.Context) error {
	if err := cloudhypervisor.VerifyBinary(ctx, b.vmmBinary); err != nil {
		return fmt.Errorf("prepare Cloud Hypervisor: %w", err)
	}
	return nil
}

func (b *Backend) hypervisorBinary(ctx context.Context) (string, error) {
	if err := cloudhypervisor.VerifyBinary(ctx, b.vmmBinary); err != nil {
		return "", mvmerrors.NewWithCause(
			http.StatusFailedDependency,
			fmt.Sprintf("Cloud Hypervisor is not available: %v", err),
			hypervisorUnavailableCode,
			err,
		)
	}
	return b.vmmBinary.Path, nil
}

func (b *Backend) runtimeSocketPaths(instanceID string) (string, string) {
	return b.paths.InstanceSocket(instanceID, cloudhypervisor.APISocketName), b.paths.InstanceVsock(instanceID)
}

func vmmSlot(metadata state.InstanceMetadata) string {
	if metadata.VMMSlot != "" {
		return metadata.VMMSlot
	}
	return metadata.ID
}

func (b *Backend) vmmViewPath(metadata state.InstanceMetadata, hostPath string) string {
	slot := vmmSlot(metadata)
	if slot == metadata.ID {
		return hostPath
	}
	relative, inside := strings.CutPrefix(hostPath, b.paths.InstanceDir(metadata.ID)+string(filepath.Separator))
	if !inside {
		return hostPath
	}
	return filepath.Join(b.paths.InstanceDir(slot), relative)
}

func terminateVMM(process cloudhypervisor.Process) error {
	return cloudhypervisor.Terminate(process, vmmTerminationGracePeriod)
}
