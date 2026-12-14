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

package builds

import (
	"context"
	"fmt"
	"maps"
	"net"
	"time"

	"github.com/snapflowio/microvm-go/internal/datadir"
	"github.com/snapflowio/microvm-go/internal/guestconfig"
	"github.com/snapflowio/microvm-go/internal/guestlog"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vm"
)

const (
	builderLogTailBytes       = 1 << 20
	builderOSUser             = "root"
	builderHome               = "/root"
	builderWorkdir            = "/"
	builderPath               = "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
	builderStateDevice        = "/dev/vdd"
	builderStateMountMode     = "rw"
	builderEnvironmentEntries = 2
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
	return spec.WorkspaceGiB, spec.WorkspaceGiB
}

func (spec Spec) WriteConfigDrive(metadata instancestore.Record, imageEnv map[string]string) error {
	env := make(map[string]string, len(imageEnv)+builderEnvironmentEntries)
	maps.Copy(env, imageEnv)
	env["HOME"] = builderHome
	env["PATH"] = builderPath
	cfg := guestconfig.Boot{
		OSUser:         builderOSUser,
		Entrypoint:     append([]string(nil), spec.Command...),
		Workdir:        builderWorkdir,
		Env:            env,
		InitMode:       guestconfig.InitModeExec,
		Hostname:       vm.Hostname(metadata.ID),
		MachineID:      vm.MachineID(metadata.ID),
		RequireCgroups: true,
		VolumeMounts: []guestconfig.VolumeMount{
			{Device: builderStateDevice, Path: spec.StateMount, Mode: builderStateMountMode},
		},
		InjectedFilePath: spec.ConfigFile.Path,
		InjectedFile:     spec.ConfigFile.Content,
	}
	cfg.GuestInit.InstanceID = metadata.ID
	cfg.GuestInit.GenerationID = metadata.GenerationID
	cfg.GuestInit.ControlAuthToken = metadata.ControlAuthToken
	if allocation := metadata.Network; allocation != nil {
		cfg.NetworkMode = guestconfig.NetworkModeStatic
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

type builderVM interface {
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
