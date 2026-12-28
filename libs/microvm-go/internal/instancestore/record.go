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

package instancestore

import (
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"os"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

const metadataFileMode = 0o600

type Record struct {
	Identity                 microvm.ArtifactIdentity `json:"identity"`
	ID                       string                   `json:"id"`
	ContainerImages          []ContainerImage         `json:"containerImages,omitempty"`
	Platform                 string                   `json:"platform"`
	HypervisorBin            string                   `json:"hypervisorBin,omitempty"`
	VMMVersion               string                   `json:"vmmVersion,omitempty"`
	KernelPath               string                   `json:"kernelPath,omitempty"`
	InitrdPath               string                   `json:"initrdPath,omitempty"`
	CPUQuota                 int64                    `json:"cpuQuota"`
	GPUQuota                 int64                    `json:"gpuQuota"`
	PCIDevices               []string                 `json:"pciDevices,omitempty"`
	GPUAssignments           []GPUAssignment          `json:"gpuAssignments,omitempty"`
	MemoryQuota              int64                    `json:"memoryQuota"`
	StorageQuota             int64                    `json:"storageQuota"`
	AdditionalDiskQuota      int64                    `json:"additionalDiskQuota,omitempty"`
	OverlayDisk              string                   `json:"overlayDisk,omitempty"`
	DockerDisk               string                   `json:"dockerDisk,omitempty"`
	ConfigDisk               string                   `json:"configDisk,omitempty"`
	AdditionalDisks          []Disk                   `json:"additionalDisks,omitempty"`
	PlatformBundles          []PlatformBundle         `json:"platformBundles,omitempty"`
	VolumeAttachments        []MountedVolume          `json:"volumeAttachments,omitempty"`
	SocketPath               string                   `json:"socketPath,omitempty"`
	VsockCID                 int64                    `json:"vsockCid,omitempty"`
	VsockSocket              string                   `json:"vsockSocket,omitempty"`
	PID                      int                      `json:"pid,omitempty"`
	NetworkEnabled           bool                     `json:"networkEnabled"`
	Network                  *NetworkAllocation       `json:"network,omitempty"`
	RequiresSecretEnv        bool                     `json:"requiresSecretEnv,omitempty"`
	Labels                   map[string]string        `json:"labels,omitempty"`
	ForkSourceInstanceID     string                   `json:"forkSourceInstanceId,omitempty"`
	State                    microvm.State            `json:"state"`
	GuestServices            []guest.Service          `json:"guestServices,omitempty"`
	GuestServiceTokens       map[string]string        `json:"guestServiceTokens,omitempty"`
	UsageMeter               UsageMeter               `json:"usageMeter"`
	CreatedAt                time.Time                `json:"createdAt"`
	UpdatedAt                time.Time                `json:"updatedAt"`
	StartedAt                *time.Time               `json:"startedAt,omitempty"`
	StoppedAt                *time.Time               `json:"stoppedAt,omitempty"`
	Termination              *guest.Termination       `json:"termination,omitempty"`
	WorkloadReadyAt          *time.Time               `json:"workloadReadyAt,omitempty"`
	Containers               []guest.ContainerStatus  `json:"containers,omitempty"`
	BootConsoleOffset        int64                    `json:"bootConsoleOffset,omitempty"`
	SnapshotIdentityQuiesced bool                     `json:"snapshotIdentityQuiesced,omitempty"`
	RestoreIdentityPending   bool                     `json:"restoreIdentityPending,omitempty"`
	SnapshotVMMVersion       string                   `json:"snapshotVmmVersion,omitempty"`
	OwnSnapshot              *SnapshotOwnership       `json:"ownSnapshot,omitempty"`
	SnapshotGeneration       uint64                   `json:"snapshotGeneration,omitempty"`
	GenerationID             string                   `json:"generationId"`
	ControlAuthToken         string                   `json:"controlAuthToken"`
	SnapshotControlAuthToken string                   `json:"snapshotControlAuthToken,omitempty"`
	RestoreControlAuthToken  string                   `json:"restoreControlAuthToken,omitempty"`
	TemplateSeed             bool                     `json:"templateSeed,omitempty"`
	TemplateKey              string                   `json:"templateKey,omitempty"`
	BuildTenant              string                   `json:"buildTenant,omitempty"`
	ImageExportSource        string                   `json:"imageExportSource,omitempty"`
	Housekeeping             bool                     `json:"housekeeping,omitempty"`
	FilesystemMaintenance    string                   `json:"filesystemMaintenance,omitempty"`
	WorkloadInitialized      bool                     `json:"workloadInitialized,omitempty"`
	RestartPolicy            *microvm.RestartPolicy   `json:"restartPolicy,omitempty"`
	RestartStatus            microvm.RestartStatus    `json:"restartStatus,omitempty"`
	RawRequest               microvm.CreateRequest    `json:"rawRequest"`
}

type ContainerImage struct {
	Container     string `json:"container"`
	Image         string `json:"image"`
	ResolvedImage string `json:"resolvedImage"`
	Disk          string `json:"disk"`
}

type PlatformBundle struct {
	Name          string                 `json:"name"`
	Version       string                 `json:"version"`
	ReleaseDigest string                 `json:"releaseDigest"`
	Required      bool                   `json:"required"`
	Reference     string                 `json:"reference"`
	Digest        string                 `json:"digest"`
	Platform      string                 `json:"platform"`
	DiskPath      string                 `json:"diskPath"`
	Serial        string                 `json:"serial"`
	Filesystem    guest.FilesystemFormat `json:"filesystem"`
	MountPath     string                 `json:"mountPath"`
	Capabilities  []guest.Feature        `json:"capabilities"`
	Components    []guest.Manifest       `json:"components"`
}

func NewRecord(request microvm.CreateRequest, platform, usageGenerationID string) Record {
	persistentRequest := request.Persistent()
	now := time.Now().UTC()
	return Record{
		Identity:      request.Identity,
		ID:            request.ID,
		Platform:      platform,
		CPUQuota:      request.CPUQuota,
		GPUQuota:      request.GPUQuota,
		MemoryQuota:   request.MemoryQuota,
		StorageQuota:  request.StorageQuota,
		Labels:        maps.Clone(request.Labels),
		RestartPolicy: request.RestartPolicy,
		State:         microvm.StateCreating,
		UsageMeter:    UsageMeter{GenerationID: usageGenerationID},
		CreatedAt:     now,
		UpdatedAt:     now,
		RawRequest:    persistentRequest,
		TemplateKey:   "",
	}
}

func (metadata Record) ImageReferences() []string {
	references := make([]string, 0, len(metadata.ContainerImages))
	for _, image := range metadata.ContainerImages {
		references = append(references, image.Image)
	}
	return references
}

func Read(paths datadir.Layout, id string) (Record, error) {
	if err := datadir.ValidateInstanceID(id); err != nil {
		return Record{}, err
	}
	data, err := os.ReadFile(paths.InstanceMetadata(id))
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return Record{}, os.ErrNotExist
		}
		return Record{}, fmt.Errorf("read instance metadata %s: %w", id, err)
	}

	var metadata Record
	if err := json.Unmarshal(data, &metadata); err != nil {
		return Record{}, fmt.Errorf("decode instance metadata %s: %w", id, err)
	}
	return metadata, nil
}

func Write(paths datadir.Layout, metadata Record) error {
	if err := datadir.ValidateInstanceID(metadata.ID); err != nil {
		return err
	}
	metadata.UpdatedAt = time.Now().UTC()
	data, err := json.MarshalIndent(metadata, "", "  ")
	if err != nil {
		return fmt.Errorf("encode instance metadata %s: %w", metadata.ID, err)
	}
	target := paths.InstanceMetadata(metadata.ID)
	if err := fileio.WriteAtomic(target, data, metadataFileMode); err != nil {
		return fmt.Errorf("install instance metadata %s: %w", metadata.ID, err)
	}
	if !durableState(metadata.State) {
		return nil
	}
	if err := fileio.SyncPaths(target); err != nil {
		return fmt.Errorf("commit instance metadata %s: %w", metadata.ID, err)
	}
	return nil
}

func durableState(runtimeState microvm.State) bool {
	switch runtimeState {
	case microvm.StateStarted,
		microvm.StateStopped,
		microvm.StateStandby,
		microvm.StatePaused,
		microvm.StateError,
		microvm.StateDestroying:
		return true
	default:
		return false
	}
}

type Listing struct {
	Instances  []Record
	Unreadable map[string]error
}

func List(paths datadir.Layout) (Listing, error) {
	listing := Listing{Unreadable: make(map[string]error)}
	entries, err := os.ReadDir(paths.InstancesDir())
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return listing, nil
		}
		return listing, fmt.Errorf("list instance metadata: %w", err)
	}
	listing.Instances = make([]Record, 0, len(entries))
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}
		metadata, err := Read(paths, entry.Name())
		switch {
		case err == nil:
			listing.Instances = append(listing.Instances, metadata)
		case !errors.Is(err, os.ErrNotExist):
			listing.Unreadable[entry.Name()] = err
		}
	}
	return listing, nil
}

func (l Listing) Err() error {
	unreadable := make([]error, 0, len(l.Unreadable))
	for id, readErr := range l.Unreadable {
		unreadable = append(unreadable, fmt.Errorf("list instance metadata %s: %w", id, readErr))
	}
	return errors.Join(unreadable...)
}

func ListRecords(paths datadir.Layout) ([]Record, error) {
	listing, err := List(paths)
	if err != nil {
		return nil, err
	}
	if err := listing.Err(); err != nil {
		return nil, err
	}
	return listing.Instances, nil
}

func (metadata *Record) ClearPodStatus() {
	metadata.WorkloadReadyAt = nil
	metadata.Containers = nil
}
