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

package forks

import (
	"fmt"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vmsocket"
)

func (m *Manager) NewRecord(source instancestore.Record, request microvm.ForkRequest) (instancestore.Record, error) {
	forked := source
	forked.ID = request.ID
	forked.Identity.InstanceID = request.ID
	forked.Identity.AssignmentGeneration = request.AssignmentGeneration
	forked.RawRequest.ID = request.ID
	forked.RawRequest.Identity.InstanceID = request.ID
	forked.RawRequest.Identity.AssignmentGeneration = request.AssignmentGeneration
	intentDigest, err := forked.RawRequest.IntentDigest()
	if err != nil {
		return instancestore.Record{}, fmt.Errorf("derive fork runtime intent: %w", err)
	}
	forked.Identity.IntentDigest = intentDigest
	forked.RawRequest.Identity.IntentDigest = intentDigest
	forked.ForkSourceInstanceID = source.ID
	forked.TemplateKey = ""
	forked.ContainerImages = slices.Clone(source.ContainerImages)
	forked.OverlayDisk = m.config.Paths.InstanceOverlay(request.ID)
	if source.DockerDisk != "" {
		forked.DockerDisk = m.config.Paths.InstanceDockerDisk(request.ID)
	}
	forked.ConfigDisk = m.config.Paths.InstanceConfigDisk(request.ID)
	forked.SocketPath, forked.VsockSocket = m.config.Launcher.SocketPaths(request.ID)
	forked.VsockCID = vmsocket.GuestCID
	forked.PID = 0
	forked.PCIDevices = nil
	forked.GPUAssignments = nil
	forked.UsageMeter = instancestore.UsageMeter{GenerationID: uuid.NewString()}
	now := time.Now().UTC()
	forked.CreatedAt = now
	forked.UpdatedAt = now
	forked.StartedAt = nil
	forked.StoppedAt = &now
	forked.State = microvm.StateStopped
	forked.SnapshotIdentityQuiesced = false
	forked.RestoreIdentityPending = false
	forked.SnapshotControlAuthToken = ""
	forked.RestoreControlAuthToken = ""
	forked.VMMVersion = ""
	forked.SnapshotVMMVersion = snapshotWriter(source)
	forked.OwnSnapshot = nil
	forked.SnapshotGeneration = 0
	if request.Start || forked.RestartPolicy == nil {
		forked.RestartStatus = microvm.RestartStatus{}
	} else {
		forked.RestartStatus = microvm.RestartStatus{BlockedReason: microvm.RestartBlockedManualStop}
	}
	forked.Termination = nil
	forked.ClearPodStatus()
	return forked, nil
}

func snapshotWriter(source instancestore.Record) string {
	if source.State == microvm.StateStarted {
		return source.VMMVersion
	}
	return source.SnapshotVMMVersion
}
