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

package guestconfig

import (
	"errors"
	"fmt"
	"maps"
	"slices"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
)

const (
	NetworkModeStatic  = NetworkMode("static")
	NetworkModeRelayed = NetworkMode("relayed")

	InitModeExec                  = "exec"
	InitModeImageExport           = "image-export"
	InitModeFilesystemMaintenance = "filesystem-maintenance"

	VolumeReadWrite = "rw"
	VolumeReadOnly  = "ro"
)

type NetworkMode string

type VolumeMount struct {
	Serial  string `json:"serial"`
	Path    string `json:"path"`
	Subpath string `json:"subpath,omitempty"`
	Mode    string `json:"mode"`
}

type PlatformBundle struct {
	Name          string                 `json:"name"`
	Version       string                 `json:"version"`
	ReleaseDigest string                 `json:"releaseDigest"`
	Required      bool                   `json:"required"`
	Reference     string                 `json:"reference"`
	Digest        string                 `json:"digest"`
	Platform      string                 `json:"platform"`
	Serial        string                 `json:"serial"`
	Filesystem    guest.FilesystemFormat `json:"filesystem"`
	MountPath     string                 `json:"mountPath"`
	Capabilities  []guest.Feature        `json:"capabilities"`
	Components    []guest.Manifest       `json:"components"`
}

type Boot struct {
	Pod              PodConfig             `json:"pod"`
	InitMode         string                `json:"initMode"`
	Hostname         string                `json:"hostname"`
	MachineID        string                `json:"machineId"`
	NetworkMode      NetworkMode           `json:"networkMode,omitempty"`
	GuestIP          string                `json:"guestIp,omitempty"`
	GuestCIDR        int                   `json:"guestCidr,omitempty"`
	GuestGW          string                `json:"guestGateway,omitempty"`
	GuestDNS         string                `json:"guestDns,omitempty"`
	GuestInit        Config                `json:"guestInit"`
	RequireCgroups   bool                  `json:"requireCgroups,omitempty"`
	RequireSecretEnv bool                  `json:"requireSecretEnv,omitempty"`
	DeferredWorkload bool                  `json:"deferredWorkload,omitempty"`
	VolumeMounts     []VolumeMount         `json:"volumeMounts,omitempty"`
	PlatformBundles  []PlatformBundle      `json:"platformBundles,omitempty"`
	GPUConnection    microvm.GPUConnection `json:"gpuConnection,omitempty"`
	Services         []guest.Service       `json:"services,omitempty"`
	InjectedFilePath string                `json:"injectedFilePath,omitempty"`
	ExportContainer  string                `json:"exportContainer,omitempty"`

	InjectedFile []byte `json:"-"`
}

type Network struct {
	Mode    NetworkMode
	IP      string
	Netmask string
	Gateway string
	DNS     string
}

type Image struct {
	Entrypoint []string
	Cmd        []string
	User       string
	WorkingDir string
	Env        map[string]string
	StopSignal string
}

type BootRequest struct {
	Pod                PodConfig
	Network            *Network
	InstanceID         string
	GenerationID       string
	Hostname           string
	MachineID          string
	GuestServiceTokens map[string]string
	ControlAuthToken   string
	VolumeMounts       []VolumeMount
	RequireSecretEnv   bool
	DeferredWorkload   bool
	PlatformBundles    []PlatformBundle
	GPUConnection      microvm.GPUConnection
}

func NewBoot(req BootRequest) Boot {
	guestConfig := Defaults()
	guestConfig.InstanceID = req.InstanceID
	guestConfig.GenerationID = req.GenerationID
	guestConfig.GuestServiceTokens = maps.Clone(req.GuestServiceTokens)
	guestConfig.ControlAuthToken = req.ControlAuthToken
	guestConfig.DeferredWorkload = req.DeferredWorkload
	for _, component := range platformComponents(req.PlatformBundles) {
		operations := guest.LifecycleOperationsFor(component)
		if component.Activation.StartsAutomatically() && len(operations) > 0 {
			guestConfig.ComponentHooks = append(guestConfig.ComponentHooks, guest.LifecycleHook{Name: component.Name, SocketPath: component.LifecycleSocket, Operations: operations})
		}
	}

	cfg := Boot{
		Pod:              req.Pod,
		InitMode:         InitModeExec,
		Hostname:         req.Hostname,
		MachineID:        req.MachineID,
		GuestInit:        guestConfig,
		VolumeMounts:     append([]VolumeMount(nil), req.VolumeMounts...),
		PlatformBundles:  clonePlatformBundles(req.PlatformBundles),
		GPUConnection:    req.GPUConnection,
		RequireSecretEnv: req.RequireSecretEnv,
		DeferredWorkload: req.DeferredWorkload,
	}
	if req.Network != nil {
		cfg.NetworkMode = req.Network.Mode
		if cfg.NetworkMode == "" {
			cfg.NetworkMode = NetworkModeStatic
		}
		cfg.GuestIP = req.Network.IP
		cfg.GuestCIDR = CIDRFromNetmask(req.Network.Netmask)
		cfg.GuestGW = req.Network.Gateway
		cfg.GuestDNS = req.Network.DNS
	}
	return cfg
}

func (cfg Boot) ValidateWorkload() error {
	if len(cfg.Pod.Containers) == 0 {
		if cfg.InitMode == InitModeExec {
			return errors.New("an exec boot needs a pod with at least one container")
		}
		return nil
	}
	if err := cfg.Pod.Validate(); err != nil {
		return fmt.Errorf("validate pod: %w", err)
	}
	return nil
}

func (cfg Boot) InternalBuilder() bool {
	return slices.ContainsFunc(cfg.VolumeMounts, func(volume VolumeMount) bool { return volume.Serial == BuilderStateDiskSerial })
}

func platformComponents(bundles []PlatformBundle) []guest.Manifest {
	var components []guest.Manifest
	for _, bundle := range bundles {
		components = append(components, bundle.Components...)
	}
	return components
}

func clonePlatformBundles(source []PlatformBundle) []PlatformBundle {
	result := make([]PlatformBundle, len(source))
	for bundleIndex, bundle := range source {
		result[bundleIndex] = bundle
		result[bundleIndex].Capabilities = slices.Clone(bundle.Capabilities)
		result[bundleIndex].Components = make([]guest.Manifest, len(bundle.Components))
		for componentIndex, component := range bundle.Components {
			result[bundleIndex].Components[componentIndex] = guest.CloneManifest(component)
		}
	}
	return result
}

func mergeEnv(base, overrides map[string]string) map[string]string {
	if len(base) == 0 {
		return maps.Clone(overrides)
	}
	merged := maps.Clone(base)
	maps.Copy(merged, overrides)
	return merged
}

func (image Image) ResolveUser(osUser string) string {
	if user := strings.TrimSpace(osUser); user != "" {
		return user
	}
	if user := strings.TrimSpace(image.User); user != "" {
		return user
	}
	return DefaultOSUser
}
