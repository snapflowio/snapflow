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

package guestinit

import (
	"errors"
	"fmt"
	"slices"
	"strings"

	"golang.org/x/sys/unix"
)

const (
	capabilityPrefix        = "CAP_"
	allCapabilities         = "ALL"
	capabilityWordBits      = 32
	capabilityUserDataWords = 2
)

func capabilityNumbers() map[string]int {
	return map[string]int{
		"CHOWN": unix.CAP_CHOWN, "DAC_OVERRIDE": unix.CAP_DAC_OVERRIDE, "DAC_READ_SEARCH": unix.CAP_DAC_READ_SEARCH,
		"FOWNER": unix.CAP_FOWNER, "FSETID": unix.CAP_FSETID, "KILL": unix.CAP_KILL, "SETGID": unix.CAP_SETGID,
		"SETUID": unix.CAP_SETUID, "SETPCAP": unix.CAP_SETPCAP, "LINUX_IMMUTABLE": unix.CAP_LINUX_IMMUTABLE,
		"NET_BIND_SERVICE": unix.CAP_NET_BIND_SERVICE, "NET_BROADCAST": unix.CAP_NET_BROADCAST,
		"NET_ADMIN": unix.CAP_NET_ADMIN, "NET_RAW": unix.CAP_NET_RAW, "IPC_LOCK": unix.CAP_IPC_LOCK,
		"IPC_OWNER": unix.CAP_IPC_OWNER, "SYS_MODULE": unix.CAP_SYS_MODULE, "SYS_RAWIO": unix.CAP_SYS_RAWIO,
		"SYS_CHROOT": unix.CAP_SYS_CHROOT, "SYS_PTRACE": unix.CAP_SYS_PTRACE, "SYS_PACCT": unix.CAP_SYS_PACCT,
		"SYS_ADMIN": unix.CAP_SYS_ADMIN, "SYS_BOOT": unix.CAP_SYS_BOOT, "SYS_NICE": unix.CAP_SYS_NICE,
		"SYS_RESOURCE": unix.CAP_SYS_RESOURCE, "SYS_TIME": unix.CAP_SYS_TIME, "SYS_TTY_CONFIG": unix.CAP_SYS_TTY_CONFIG,
		"MKNOD": unix.CAP_MKNOD, "LEASE": unix.CAP_LEASE, "AUDIT_WRITE": unix.CAP_AUDIT_WRITE,
		"AUDIT_CONTROL": unix.CAP_AUDIT_CONTROL, "SETFCAP": unix.CAP_SETFCAP, "MAC_OVERRIDE": unix.CAP_MAC_OVERRIDE,
		"MAC_ADMIN": unix.CAP_MAC_ADMIN, "SYSLOG": unix.CAP_SYSLOG, "WAKE_ALARM": unix.CAP_WAKE_ALARM,
		"BLOCK_SUSPEND": unix.CAP_BLOCK_SUSPEND, "AUDIT_READ": unix.CAP_AUDIT_READ, "PERFMON": unix.CAP_PERFMON,
		"BPF": unix.CAP_BPF, "CHECKPOINT_RESTORE": unix.CAP_CHECKPOINT_RESTORE,
	}
}

func dockerDefaultCapabilities() []string {
	return []string{
		"CHOWN", "DAC_OVERRIDE", "FSETID", "FOWNER", "MKNOD", "NET_RAW", "SETGID",
		"SETUID", "SETFCAP", "SETPCAP", "NET_BIND_SERVICE", "SYS_CHROOT", "KILL", "AUDIT_WRITE",
	}
}

func resolveCapabilities(privileged bool, added, dropped []string) ([]int, error) {
	if privileged {
		return everyCapability(), nil
	}
	selected := make(map[int]bool)
	if !containsAllCapabilities(dropped) {
		if err := setCapabilities(selected, dockerDefaultCapabilities(), true); err != nil {
			return nil, err
		}
	}
	if containsAllCapabilities(added) {
		for _, capability := range everyCapability() {
			selected[capability] = true
		}
	} else if err := setCapabilities(selected, added, true); err != nil {
		return nil, err
	}
	if !containsAllCapabilities(dropped) {
		if err := setCapabilities(selected, dropped, false); err != nil {
			return nil, err
		}
	}
	capabilities := make([]int, 0, len(selected))
	for capability, enabled := range selected {
		if enabled {
			capabilities = append(capabilities, capability)
		}
	}
	slices.Sort(capabilities)
	return capabilities, nil
}

func setCapabilities(selected map[int]bool, names []string, enabled bool) error {
	numbers := capabilityNumbers()
	for _, name := range names {
		number, found := numbers[strings.TrimPrefix(strings.ToUpper(strings.TrimSpace(name)), capabilityPrefix)]
		if !found {
			return fmt.Errorf("unknown capability %q", name)
		}
		selected[number] = enabled
	}
	return nil
}

func containsAllCapabilities(names []string) bool {
	return slices.ContainsFunc(names, func(name string) bool { return strings.EqualFold(strings.TrimSpace(name), allCapabilities) })
}

func everyCapability() []int {
	capabilities := make([]int, 0, unix.CAP_LAST_CAP+1)
	for capability := 0; capability <= unix.CAP_LAST_CAP; capability++ {
		capabilities = append(capabilities, capability)
	}
	return capabilities
}

func limitCapabilities(capabilities []int) error {
	for capability := 0; capability <= unix.CAP_LAST_CAP; capability++ {
		if slices.Contains(capabilities, capability) {
			continue
		}
		if err := unix.Prctl(unix.PR_CAPBSET_DROP, uintptr(capability), 0, 0, 0); err != nil && !errors.Is(err, unix.EINVAL) {
			return fmt.Errorf("drop capability %d from the bounding set: %w", capability, err)
		}
	}
	header := unix.CapUserHeader{Version: unix.LINUX_CAPABILITY_VERSION_3}
	var data [capabilityUserDataWords]unix.CapUserData
	if err := unix.Capget(&header, &data[0]); err != nil {
		return fmt.Errorf("read process capabilities: %w", err)
	}
	for index := range data {
		data[index].Inheritable = 0
	}
	for _, capability := range capabilities {
		data[capability/capabilityWordBits].Inheritable |= 1 << (uint(capability) % capabilityWordBits)
	}
	if err := unix.Capset(&header, &data[0]); err != nil {
		return fmt.Errorf("set inheritable capabilities: %w", err)
	}
	return nil
}
