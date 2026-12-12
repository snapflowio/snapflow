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
	"fmt"
	"maps"
	"slices"
	"strings"

	"github.com/snapflowio/microvm-go/guest"
)

const (
	NetworkModeStatic = NetworkMode("static")

	InitModeExec                  = "exec"
	InitModeImageExport           = "image-export"
	InitModeFilesystemMaintenance = "filesystem-maintenance"

	KernelParameter   = "snapflow.config"
	InstanceDevice    = "/dev/vdc"
	MaintenanceDevice = "/dev/vda"
)

type NetworkMode string

type VolumeMount struct {
	Device        string `json:"device"`
	Path          string `json:"path"`
	Subpath       string `json:"subpath,omitempty"`
	Mode          string `json:"mode"`
	OverlayDevice string `json:"overlayDevice,omitempty"`
}

type PlatformBundle struct {
	Name          string                    `json:"name"`
	Version       string                    `json:"version"`
	ReleaseDigest string                    `json:"releaseDigest"`
	Required      bool                      `json:"required"`
	Reference     string                    `json:"reference"`
	Digest        string                    `json:"digest"`
	Platform      string                    `json:"platform"`
	Device        string                    `json:"device"`
	Filesystem    guest.FilesystemFormat    `json:"filesystem"`
	MountPath     string                    `json:"mountPath"`
	Capabilities  []guest.SandboxCapability `json:"capabilities"`
	Components    []guest.Manifest          `json:"components"`
}

type Boot struct {
	OSUser           string              `json:"osUser"`
	Entrypoint       []string            `json:"entrypoint,omitempty"`
	Cmd              []string            `json:"cmd,omitempty"`
	Workdir          string              `json:"workdir"`
	Env              map[string]string   `json:"env,omitempty"`
	InitMode         string              `json:"initMode"`
	Hostname         string              `json:"hostname"`
	MachineID        string              `json:"machineId"`
	NetworkMode      NetworkMode         `json:"networkMode,omitempty"`
	GuestIP          string              `json:"guestIp,omitempty"`
	GuestCIDR        int                 `json:"guestCidr,omitempty"`
	GuestGW          string              `json:"guestGateway,omitempty"`
	GuestDNS         string              `json:"guestDns,omitempty"`
	Hosts            []HostsEntry        `json:"hosts,omitempty"`
	GuestInit        Config              `json:"guestInit"`
	RequireCgroups   bool                `json:"requireCgroups,omitempty"`
	RequireSecretEnv bool                `json:"requireSecretEnv,omitempty"`
	DeferredWorkload bool                `json:"deferredWorkload,omitempty"`
	VolumeMounts     []VolumeMount       `json:"volumeMounts,omitempty"`
	PlatformBundles  []PlatformBundle    `json:"platformBundles,omitempty"`
	InjectedFilePath string              `json:"injectedFilePath,omitempty"`
	Workload         *guest.WorkloadSpec `json:"workload,omitempty"`
	StopSignal       string              `json:"stopSignal,omitempty"`

	InjectedFile []byte `json:"-"`
}

type HostsEntry struct {
	Address string   `json:"address"`
	Aliases []string `json:"aliases"`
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
}

type BootRequest struct {
	OSUser             string
	Image              Image
	RuntimeEnv         map[string]string
	Entrypoint         []string
	Network            *Network
	Hosts              []HostsEntry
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
}

func NewBoot(req BootRequest) Boot {
	entrypoint, command := req.Image.ResolveCommand(req.Entrypoint)
	osUser := req.Image.ResolveUser(req.OSUser)
	workdir := req.Image.WorkingDir
	if workdir == "" {
		workdir = "/"
	}
	guestConfig := Defaults()
	guestConfig.ProjectDir = workdir
	guestConfig.OSUser = osUser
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
		OSUser:           osUser,
		Entrypoint:       entrypoint,
		Cmd:              command,
		Workdir:          workdir,
		Env:              mergeEnv(req.Image.Env, req.RuntimeEnv),
		InitMode:         InitModeExec,
		Hostname:         req.Hostname,
		MachineID:        req.MachineID,
		GuestInit:        guestConfig,
		VolumeMounts:     append([]VolumeMount(nil), req.VolumeMounts...),
		PlatformBundles:  clonePlatformBundles(req.PlatformBundles),
		RequireSecretEnv: req.RequireSecretEnv,
		DeferredWorkload: req.DeferredWorkload,
		Hosts:            cloneHostsEntries(req.Hosts),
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
	if err := cfg.Workload.Validate(); err != nil {
		return fmt.Errorf("validate workload lifecycle: %w", err)
	}
	if err := guest.ValidateWorkloadStopSignal(cfg.StopSignal); err != nil {
		return fmt.Errorf("validate workload stop signal: %w", err)
	}
	return nil
}

func cloneHostsEntries(source []HostsEntry) []HostsEntry {
	result := make([]HostsEntry, len(source))
	for index, entry := range source {
		result[index] = HostsEntry{Address: entry.Address, Aliases: append([]string(nil), entry.Aliases...)}
	}
	return result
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
	if len(base) == 0 && len(overrides) == 0 {
		return nil
	}
	out := make(map[string]string, len(base)+len(overrides))
	for key, value := range base {
		out[key] = value
	}
	for key, value := range overrides {
		out[key] = value
	}
	return out
}

func (image Image) ResolveCommand(entrypoint []string) ([]string, []string) {
	if len(entrypoint) > 0 {
		return slices.Clone(entrypoint), nil
	}
	return slices.Clone(image.Entrypoint), slices.Clone(image.Cmd)
}

func (image Image) ResolveArgs(entrypoint []string) []string {
	resolvedEntrypoint, command := image.ResolveCommand(entrypoint)
	return slices.Concat(resolvedEntrypoint, command)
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
