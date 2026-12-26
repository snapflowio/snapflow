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

//go:build linux

package cloudhypervisor

import (
	"path/filepath"
	"strings"

	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/vmm/backends/cloudhypervisor/vmmapi"
)

const (
	landlockReadAccess      = "r"
	landlockReadWriteAccess = "rw"
	virtualNetworkSysfsRoot = "/sys/devices/virtual/net"
	defaultMemoryBytes      = 128 * 1024 * 1024
)

func toVMConfig(cfg vmm.Config) vmmapi.VmConfig {
	vcpus := max(cfg.VCPUs, 1)
	disks := diskConfigs(cfg.Disks)
	return vmmapi.VmConfig{
		Payload: vmmapi.PayloadConfig{
			Kernel:    new(cfg.KernelPath),
			Cmdline:   new(cfg.KernelArgs),
			Initramfs: new(cfg.InitrdPath),
		},
		Cpus: &vmmapi.CpusConfig{
			BootVcpus:      vcpus,
			MaxVcpus:       vcpus,
			CoreScheduling: new(vmmapi.CoreSchedulingModeOff),
		},
		Memory: &vmmapi.MemoryConfig{
			Size:   bytesToMemoryBytes(cfg.MemoryBytes),
			Shared: new(false),
			Thp:    new(cfg.GuestMemory.TransparentHugePages),
		},
		Disks:          &disks,
		Net:            netConfigs(cfg.Networks),
		Vsock:          vsockConfiguration(cfg),
		Devices:        deviceConfigs(cfg.PCIDevices),
		Serial:         serialConfiguration(cfg.SerialLogPath),
		Console:        &vmmapi.ConsoleConfig{Mode: vmmapi.ConsoleModeOff},
		Balloon:        balloonConfiguration(cfg.GuestMemory),
		LandlockEnable: new(true),
		LandlockRules:  landlockRules(cfg),
	}
}

func diskConfigs(disks []vmm.Disk) []vmmapi.DiskConfig {
	configs := make([]vmmapi.DiskConfig, 0, len(disks))
	for _, disk := range disks {
		config := vmmapi.DiskConfig{
			Path:      new(disk.Path),
			Serial:    new(disk.Serial),
			Readonly:  new(disk.Readonly),
			ImageType: new(vmmapi.ImageTypeRaw),
		}
		if disk.Direct {
			config.Direct = new(true)
		}
		configs = append(configs, config)
	}
	return configs
}

func netConfigs(networks []vmm.NetworkDevice) *[]vmmapi.NetConfig {
	if len(networks) == 0 {
		return nil
	}
	values := make([]vmmapi.NetConfig, 0, len(networks))
	for _, network := range networks {
		values = append(values, vmmapi.NetConfig{
			Tap:  new(network.TAPDevice),
			Ip:   new(network.IP),
			Mac:  new(network.MAC),
			Mask: new(network.Netmask),
		})
	}
	return &values
}

func vsockConfiguration(cfg vmm.Config) *vmmapi.VsockConfig {
	if cfg.VsockCID <= 0 || cfg.VsockSocket == "" {
		return nil
	}
	return &vmmapi.VsockConfig{Cid: cfg.VsockCID, Socket: cfg.VsockSocket}
}

func deviceConfigs(paths []string) *[]vmmapi.DeviceConfig {
	if len(paths) == 0 {
		return nil
	}
	values := make([]vmmapi.DeviceConfig, 0, len(paths))
	for _, path := range paths {
		values = append(values, vmmapi.DeviceConfig{Path: new(path)})
	}
	return &values
}

func balloonConfiguration(memory vmm.GuestMemoryConfig) *vmmapi.BalloonConfig {
	if !memory.EnableBalloon {
		return nil
	}
	balloon := &vmmapi.BalloonConfig{Size: 0}
	if memory.DeflateOnOOM {
		balloon.DeflateOnOom = new(true)
	}
	if memory.FreePageReporting {
		balloon.FreePageReporting = new(true)
	}
	return balloon
}

func serialConfiguration(serialLogPath string) *vmmapi.SerialConfig {
	if strings.TrimSpace(serialLogPath) == "" {
		return &vmmapi.SerialConfig{Mode: vmmapi.ConsoleModeOff}
	}
	return &vmmapi.SerialConfig{Mode: vmmapi.ConsoleModeFile, File: new(serialLogPath)}
}

func landlockRules(cfg vmm.Config) *[]vmmapi.LandlockConfig {
	rules := make([]vmmapi.LandlockConfig, 0, len(cfg.Jail.Writable)+len(cfg.Jail.ReadOnly)+len(cfg.Networks))
	for _, path := range cfg.Jail.Writable {
		rules = append(rules, vmmapi.LandlockConfig{Path: path, Access: landlockReadWriteAccess})
	}
	for _, path := range cfg.Jail.ReadOnly {
		rules = append(rules, vmmapi.LandlockConfig{Path: path, Access: landlockReadAccess})
	}
	for _, network := range cfg.Networks {
		if tapDevice := strings.TrimSpace(network.TAPDevice); tapDevice != "" {
			rules = append(rules, vmmapi.LandlockConfig{
				Path:   filepath.Join(virtualNetworkSysfsRoot, tapDevice),
				Access: landlockReadAccess,
			})
		}
	}
	if len(rules) == 0 {
		return nil
	}
	return &rules
}

func bytesToMemoryBytes(bytes int64) int64 {
	if bytes <= 0 {
		return defaultMemoryBytes
	}
	return bytes
}
