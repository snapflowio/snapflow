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

package builder

import (
	"context"
	"errors"
	"fmt"
	"maps"
	"net"
	"slices"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/log"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vm/vmspec"
)

const (
	builderLogTailBytes   = 64 << 10
	builderOSUser         = "root"
	builderHome           = "/root"
	builderWorkdir        = "/"
	builderPath           = "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
	builderStateMountMode = "rw"
	builderContainerName  = "builder"
	builderHomeVariable   = "HOME"
	builderPathVariable   = "PATH"
)

type File struct {
	Path    string
	Content []byte
}

type Spec struct {
	ID           string
	Tenant       string
	BuilderImage string
	Platform     string
	StateDisk    string
	StateMount   string
	Command      []string
	Env          map[string]string
	ConfigFile   File
	CPUVCPUs     int64
	MemoryGiB    int64
	WorkspaceGiB int64
}

type Phases struct {
	BuilderImage time.Duration
	Prepare      time.Duration
	Launch       time.Duration
}

type Logs struct {
	Application string
	VMM         string
}

func (spec Spec) DiskQuotas() (overlayGiB, stateGiB int64) {
	return builderOverlayGiB, spec.WorkspaceGiB
}

func (spec Spec) Pod() microvm.PodSpec {
	environment := map[string]string{builderHomeVariable: builderHome, builderPathVariable: builderPath}
	maps.Copy(environment, spec.Env)
	return microvm.PodSpec{Containers: []microvm.ContainerSpec{{
		Name:       builderContainerName,
		Image:      spec.BuilderImage,
		Entrypoint: slices.Clone(spec.Command),
		User:       builderOSUser,
		Workdir:    builderWorkdir,
		Env:        environment,
		Privileged: true,
	}}}
}

func (spec Spec) WriteConfigDrive(metadata instancestore.Record, image guestconfig.Image) error {
	pod, err := guestconfig.ResolvePod(spec.Pod(), []guestconfig.Image{image})
	if err != nil {
		return fmt.Errorf("resolve the builder pod: %w", err)
	}
	cfg := guestconfig.Boot{
		Pod:            guestconfig.NewPodConfig(pod),
		InitMode:       guestconfig.InitModeExec,
		Hostname:       vmspec.Hostname(metadata.ID),
		MachineID:      vmspec.MachineID(metadata.ID),
		RequireCgroups: true,
		Services:       []guest.Service{{Name: builderDaemonService, Port: uint32(builderDaemonPort), Loopback: true}},
		VolumeMounts: []guestconfig.VolumeMount{
			{Serial: guestconfig.BuilderStateDiskSerial, Path: spec.StateMount, Mode: builderStateMountMode},
		},
		InjectedFilePath: spec.ConfigFile.Path,
		InjectedFile:     spec.ConfigFile.Content,
	}
	cfg.GuestInit.InstanceID = metadata.ID
	cfg.GuestInit.GenerationID = metadata.GenerationID
	cfg.GuestInit.ControlAuthToken = metadata.ControlAuthToken
	if allocation := metadata.Network; allocation != nil {
		cfg.NetworkMode = vmspec.GuestNetworkMode
		cfg.GuestIP = allocation.IP
		cfg.GuestCIDR = guestconfig.CIDRFromNetmask(allocation.Netmask)
		cfg.GuestGW = allocation.Gateway
		cfg.GuestDNS = allocation.DNS
	}
	if err := guestconfig.WriteDrive(metadata.ConfigDisk, cfg); err != nil {
		return fmt.Errorf("create builder config drive: %w", err)
	}
	return nil
}

var ErrBuilderExited = errors.New("the organization builder VM exited")

type VM interface {
	Start(ctx context.Context, spec Spec) (Phases, error)
	Dial(ctx context.Context, id string, port uint16) (net.Conn, error)
	Stop(ctx context.Context, id string) error
	DiskHeadroom(id string) (int64, error)
}

func readLogs(paths datadir.Layout, id string) Logs {
	return Logs{
		Application: readLogFile(paths.InstanceAppLog(id)),
		VMM:         readLogFile(paths.InstanceVMMLog(id)),
	}
}

func readLogFile(path string) string {
	data, err := guestlog.ReadTail(path, builderLogTailBytes)
	if err != nil {
		return ""
	}
	return guestlog.Text(string(data), builderLogTailBytes)
}
