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
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/url"
	"time"

	"github.com/snapflowio/microvm-go/guest"
)

type ImageInfo struct {
	Reference  string
	Repository string
	Digest     string
	Platform   string
	Entrypoint []string
	Command    []string
	SizeBytes  int64
}

type Observation struct {
	ID                  string           `json:"id"`
	Identity            ArtifactIdentity `json:"identity"`
	GenerationID        string           `json:"generationId"`
	Images              []string         `json:"images,omitempty"`
	Info                Info             `json:"info"`
	ControlPlaneManaged bool             `json:"controlPlaneManaged"`
	BuildTenant         string           `json:"buildTenant,omitempty"`
	InspectionComplete  bool             `json:"inspectionComplete"`
}

type AbuseSample struct {
	Guard                GuardReading
	InternetEgressBytes  uint64
	InternetIngressBytes uint64
	MachineIngressBytes  uint64
	CPUUsageMicros       uint64
	VCPUs                int64
	SampledAt            time.Time
	Running              bool
}

type UsageSample struct {
	Sequence             uint64
	InternetEgressBytes  uint64
	InternetIngressBytes uint64
	MachineEgressBytes   uint64
	MachineIngressBytes  uint64
	PeerBytes            uint64
	TapEgressBytes       uint64
	TapIngressBytes      uint64
	SampledAt            time.Time
	GenerationID         string
	AssignmentGeneration int
	State                string
	RunningMillis        uint64
	CPUVCPUs             int64
	MemoryGiB            int64
	StorageGiB           int64
	GPUCount             int64
}

type ProxyTarget struct {
	URL             *url.URL
	Transport       http.RoundTripper
	DialContext     func(ctx context.Context, network, address string) (net.Conn, error)
	Headers         http.Header
	Credential      string
	ObserveResponse func(context.Context, int) error
}

type PortProtocol string

const (
	PortTCP PortProtocol = "tcp"
	PortUDP PortProtocol = "udp"
)

type UnplannedStopReason string

const (
	UnplannedStopSnapshotIncompatible UnplannedStopReason = "snapshot_incompatible"
)

func (r UnplannedStopReason) String() string { return string(r) }

func CrashedTermination(message string, at time.Time) *guest.Termination {
	return &guest.Termination{Reason: guest.TerminationCrashed, Message: message, At: at.UTC()}
}

type PortTarget struct {
	Protocol PortProtocol
	Port     uint16
}

func (t PortTarget) Validate() error {
	if t.Protocol != PortTCP && t.Protocol != PortUDP {
		return fmt.Errorf("runtime port protocol must be %q or %q", PortTCP, PortUDP)
	}
	if t.Port == 0 {
		return errors.New("runtime port must be between 1 and 65535")
	}
	return nil
}

func (t ProxyTarget) ApplyHeaders(destination http.Header) {
	for name, values := range t.Headers {
		destination.Del(name)
		for _, value := range values {
			destination.Add(name, value)
		}
	}
}

type State string

const (
	StateCreating     State = "creating"
	StateRestoring    State = "restoring"
	StateDestroyed    State = "destroyed"
	StateDestroying   State = "destroying"
	StateStarted      State = "started"
	StatePaused       State = "paused"
	StateStandby      State = "standby"
	StateStopped      State = "stopped"
	StateStarting     State = "starting"
	StateStopping     State = "stopping"
	StateResizing     State = "resizing"
	StateError        State = "error"
	StateUnknown      State = "unknown"
	StatePullingImage State = "pulling_image"
)

func (s State) String() string { return string(s) }
