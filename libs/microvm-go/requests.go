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
	"context"
	"time"

	"github.com/google/go-containerregistry/pkg/authn"
	"github.com/snapflowio/microvm-go/guest"
)

type Registry struct {
	URL      string  `json:"url"`
	Project  *string `json:"project"`
	Username string  `json:"username"`
	Password string  `json:"password"`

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
	InstanceID              string `json:"instanceId"`
	AssignmentGeneration    int    `json:"assignmentGeneration"`
	LifecycleGeneration     int    `json:"lifecycleGeneration"`
	SpecificationGeneration int    `json:"specificationGeneration"`
	IntentDigest            string `json:"intentDigest"`
}

type CreateRequest struct {
	Identity                ArtifactIdentity   `json:"identity"`
	ID                      string             `json:"id"`
	Pod                     PodSpec            `json:"pod"`
	ImagePullPolicy         PullPolicy         `json:"imagePullPolicy,omitempty"`
	InitialState            InitialState       `json:"initialState,omitempty"`
	Platform                string             `json:"platform,omitempty"`
	CPUQuota                int64              `json:"cpuQuota"`
	CPUShare                *CPUShare          `json:"cpuShare,omitempty"`
	GPUQuota                int64              `json:"gpuQuota"`
	ScreenGPU               bool               `json:"screenGpu,omitempty"`
	MemoryQuota             int64              `json:"memoryQuota"`
	StorageQuota            int64              `json:"storageQuota"`
	SecretEnv               map[string]string  `json:"secretEnv,omitempty"`
	Labels                  map[string]string  `json:"labels,omitempty"`
	NetworkBlockAll         *bool              `json:"networkBlockAll,omitempty"`
	NetworkAllowList        *string            `json:"networkAllowList,omitempty"`
	DomainAllowList         *string            `json:"domainAllowList,omitempty"`
	EgressBandwidthBPS      *uint64            `json:"egressBandwidthBps,omitempty"`
	IngressBandwidthBPS     *uint64            `json:"ingressBandwidthBps,omitempty"`
	NewConnectionsPerSecond *uint32            `json:"newConnectionsPerSecond,omitempty"`
	TrafficExempt           bool               `json:"trafficExempt,omitempty"`
	Registry                *Registry          `json:"registry,omitempty"`
	Volumes                 []VolumeAttachment `json:"volumes,omitempty"`
	RestartPolicy           *RestartPolicy     `json:"restartPolicy,omitempty"`
	Capabilities            []guest.Feature    `json:"capabilities"`
	DirectIO                bool               `json:"directIo,omitempty"`
	UseTemplate             bool               `json:"useTemplate,omitempty"`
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
	InstanceID   string            `json:"instanceId"`
	GenerationID string            `json:"generationId"`
	SecretEnv    map[string]string `json:"secretEnv,omitempty"`
	Pod          PodSpec           `json:"pod"`
}

type CPUShare struct {
	Group                string `json:"group"`
	GuaranteedMilliVCPUs int64  `json:"guaranteedMilliVcpus"`
}

type ResizeRequest struct {
	CPU                  *int64    `json:"cpu,omitempty"`
	CPUShare             *CPUShare `json:"cpuShare,omitempty"`
	GPU                  *int64    `json:"gpu,omitempty"`
	Memory               *int64    `json:"memory,omitempty"`
	Storage              *int64    `json:"storage,omitempty"`
	AssignmentGeneration int       `json:"assignmentGeneration,omitempty"`
}

type SecretEnvSource func(ctx context.Context, instanceID string) (map[string]string, error)

type StartRequest struct {
	SecretEnv            map[string]string       `json:"secretEnv,omitempty"`
	Initialization       *WorkloadInitialization `json:"initialization,omitempty"`
	AssignmentGeneration int                     `json:"assignmentGeneration,omitempty"`
}

type StopRequest struct {
	Force                bool           `json:"force,omitempty"`
	GracePeriod          *time.Duration `json:"gracePeriod,omitempty"`
	AssignmentGeneration int            `json:"assignmentGeneration,omitempty"`
	EngineStop           bool           `json:"engineStop,omitempty"`
}

type ExportSource string

const (
	ExportStopped  ExportSource = "stopped"
	ExportQuiesced ExportSource = "quiesced"
)

type ExportImageRequest struct {
	Source    ExportSource `json:"source,omitempty"`
	Reference string       `json:"reference,omitempty"`
	Registry  *Registry    `json:"registry"`
}

type ForkRequest struct {
	ID                   string            `json:"id"`
	Start                bool              `json:"start,omitempty"`
	SecretEnv            map[string]string `json:"secretEnv,omitempty"`
	AssignmentGeneration int               `json:"assignmentGeneration"`
	SnapshotDiskGiB      int64             `json:"snapshotDiskGiB"`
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
	State           State                   `json:"state"`
	CPUVCPUs        int64                   `json:"cpuVcpus"`
	CPUShare        *CPUShare               `json:"cpuShare,omitempty"`
	MemoryGiB       int64                   `json:"memoryGiB"`
	StorageGiB      int64                   `json:"storageGiB"`
	ForkDiskGiB     int64                   `json:"forkDiskGiB"`
	RestartPolicy   *RestartPolicy          `json:"restartPolicy,omitempty"`
	RestartStatus   RestartStatus           `json:"restartStatus"`
	Termination     *guest.Termination      `json:"termination,omitempty"`
	WorkloadReadyAt *time.Time              `json:"workloadReadyAt,omitempty"`
	Containers      []guest.ContainerStatus `json:"containers,omitempty"`
}

func (r StopRequest) PodGrace(pod PodSpec) time.Duration {
	if r.GracePeriod == nil {
		return pod.StopGrace()
	}
	return guest.ClampStopGrace(*r.GracePeriod)
}
