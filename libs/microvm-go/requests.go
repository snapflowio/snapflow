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

package microvm

import (
	"time"

	"github.com/google/go-containerregistry/pkg/authn"
	"github.com/snapflowio/microvm-go/guest"
)

type Registry struct {
	URL      string  `json:"url" validate:"required"`
	Project  *string `json:"project"`
	Username string  `json:"username" validate:"required"`
	Password string  `json:"password" validate:"required"`

	Authenticator authn.Authenticator `json:"-"`
}

type (
	PullPolicy   string
	InitialState string
)

const (
	PullIfNotPresent PullPolicy = "IfNotPresent"
	PullNever        PullPolicy = "Never"

	InitialStateRunning InitialState = "running"
	InitialStateStopped InitialState = "stopped"
)

type ArtifactIdentity struct {
	InstanceID              string `json:"instanceId" validate:"required,uuid"`
	AssignmentGeneration    int    `json:"assignmentGeneration" validate:"min=1"`
	LifecycleGeneration     int    `json:"lifecycleGeneration" validate:"min=1"`
	SpecificationGeneration int    `json:"specificationGeneration" validate:"min=0"`
	IntentDigest            string `json:"intentDigest" validate:"required"`
}

type CreateRequest struct {
	Identity                ArtifactIdentity          `json:"identity"`
	ID                      string                    `json:"id" validate:"required,uuid"`
	UserID                  string                    `json:"userId" validate:"required"`
	Image                   string                    `json:"image" validate:"required"`
	ImagePullPolicy         PullPolicy                `json:"imagePullPolicy,omitempty"`
	InitialState            InitialState              `json:"initialState,omitempty"`
	Platform                string                    `json:"platform,omitempty"`
	OSUser                  string                    `json:"osUser,omitempty"`
	CPUQuota                int64                     `json:"cpuQuota" validate:"min=1"`
	GPUQuota                int64                     `json:"gpuQuota" validate:"min=0"`
	MemoryQuota             int64                     `json:"memoryQuota" validate:"min=1"`
	StorageQuota            int64                     `json:"storageQuota" validate:"min=1"`
	Env                     map[string]string         `json:"env,omitempty"`
	SecretEnv               map[string]string         `json:"secretEnv,omitempty"`
	Labels                  map[string]string         `json:"labels,omitempty"`
	NetworkBlockAll         *bool                     `json:"networkBlockAll,omitempty"`
	NetworkAllowList        *string                   `json:"networkAllowList,omitempty"`
	DomainAllowList         *string                   `json:"domainAllowList,omitempty"`
	EgressBandwidthBPS      *uint64                   `json:"egressBandwidthBps,omitempty"`
	IngressBandwidthBPS     *uint64                   `json:"ingressBandwidthBps,omitempty"`
	NewConnectionsPerSecond *uint32                   `json:"newConnectionsPerSecond,omitempty"`
	TrafficExempt           bool                      `json:"trafficExempt,omitempty"`
	NetworkName             string                    `json:"networkName,omitempty"`
	LinkedPeerID            string                    `json:"linkedPeerId,omitempty" validate:"omitempty,uuid"`
	Registry                *Registry                 `json:"registry,omitempty"`
	Entrypoint              []string                  `json:"entrypoint,omitempty"`
	Volumes                 []VolumeAttachment        `json:"volumes,omitempty"`
	RestartPolicy           *RestartPolicy            `json:"restartPolicy,omitempty"`
	Workload                *guest.WorkloadSpec       `json:"workload,omitempty"`
	Capabilities            []guest.SandboxCapability `json:"capabilities"`
	DirectIO                bool                      `json:"directIo,omitempty"`
}

func (r CreateRequest) Persistent() CreateRequest {
	r.SecretEnv = nil
	r.Registry = nil
	if len(r.Volumes) == 0 {
		return r
	}
	r.Volumes = append([]VolumeAttachment(nil), r.Volumes...)
	for index := range r.Volumes {
		r.Volumes[index].Restore = nil
	}
	return r
}

type WorkloadInitialization struct {
	InstanceID   string              `json:"instanceId"`
	GenerationID string              `json:"generationId"`
	OSUser       string              `json:"osUser"`
	Env          map[string]string   `json:"env,omitempty"`
	SecretEnv    map[string]string   `json:"secretEnv,omitempty"`
	Entrypoint   []string            `json:"entrypoint,omitempty"`
	Workload     *guest.WorkloadSpec `json:"workload,omitempty"`
	StopSignal   string              `json:"stopSignal,omitempty"`
}

type ResizeRequest struct {
	CPU                  *int64 `json:"cpu,omitempty" validate:"omitempty,min=1"`
	GPU                  *int64 `json:"gpu,omitempty" validate:"omitempty,min=0"`
	Memory               *int64 `json:"memory,omitempty" validate:"omitempty,min=1"`
	Storage              *int64 `json:"storage,omitempty" validate:"omitempty,min=1"`
	AssignmentGeneration int    `json:"assignmentGeneration,omitempty" validate:"min=0"`
}

type StartRequest struct {
	SecretEnv            map[string]string       `json:"secretEnv,omitempty"`
	Initialization       *WorkloadInitialization `json:"initialization,omitempty"`
	AssignmentGeneration int                     `json:"assignmentGeneration,omitempty" validate:"min=0"`
}

type StopRequest struct {
	Force                bool           `json:"force,omitempty"`
	GracePeriod          *time.Duration `json:"gracePeriod,omitempty"`
	AssignmentGeneration int            `json:"assignmentGeneration,omitempty" validate:"min=0"`
}

type ExportSource string

const (
	ExportStopped  ExportSource = "stopped"
	ExportQuiesced ExportSource = "quiesced"
)

type ExportImageRequest struct {
	Source    ExportSource `json:"source,omitempty"`
	Reference string       `json:"reference,omitempty"`
	Registry  *Registry    `json:"registry" validate:"required"`
}

type ForkRequest struct {
	ID                   string            `json:"id" validate:"required,uuid"`
	Start                bool              `json:"start,omitempty"`
	SecretEnv            map[string]string `json:"secretEnv,omitempty"`
	AssignmentGeneration int               `json:"assignmentGeneration" validate:"min=1"`
	SnapshotDiskGiB      int64             `json:"snapshotDiskGiB" validate:"min=0"`
}

type NetworkSettings struct {
	NetworkBlockAll         *bool   `json:"networkBlockAll,omitempty"`
	NetworkAllowList        *string `json:"networkAllowList,omitempty"`
	DomainAllowList         *string `json:"domainAllowList,omitempty"`
	EgressBandwidthBPS      *uint64 `json:"egressBandwidthBps,omitempty"`
	IngressBandwidthBPS     *uint64 `json:"ingressBandwidthBps,omitempty"`
	NewConnectionsPerSecond *uint32 `json:"newConnectionsPerSecond,omitempty"`
}

type Info struct {
	State           State              `json:"state"`
	CPUVCPUs        int64              `json:"cpuVcpus"`
	MemoryGiB       int64              `json:"memoryGiB"`
	StorageGiB      int64              `json:"storageGiB"`
	ForkDiskGiB     int64              `json:"forkDiskGiB"`
	RestartPolicy   *RestartPolicy     `json:"restartPolicy,omitempty"`
	RestartStatus   RestartStatus      `json:"restartStatus"`
	Termination     *guest.Termination `json:"termination,omitempty"`
	WorkloadReadyAt *time.Time         `json:"workloadReadyAt,omitempty"`
}

type BuildRequest struct {
	Image                  string                `json:"image,omitempty"`
	LogReference           string                `json:"logReference,omitempty"`
	BuildLogUploadURL      string                `json:"buildLogUploadUrl,omitempty"`
	Registry               *Registry             `json:"registry,omitempty"`
	SourceRegistries       []Registry            `json:"sourceRegistries,omitempty"`
	Dockerfile             string                `json:"dockerfile" validate:"required"`
	Contexts               []BuildContextArchive `json:"contexts,omitempty"`
	PushToInternalRegistry bool                  `json:"pushToInternalRegistry"`
	CacheRegistry          *Registry             `json:"cacheRegistry" validate:"required"`
	Tenant                 string                `json:"tenant" validate:"required"`
}

type BuildContextArchive struct {
	Hash        string `json:"hash" validate:"required"`
	DownloadURL string `json:"downloadUrl" validate:"required,url"`
}

func (r StopRequest) WorkloadGrace(spec *guest.WorkloadSpec) time.Duration {
	if r.GracePeriod == nil {
		return spec.StopGrace()
	}
	return guest.ClampStopGrace(*r.GracePeriod)
}
