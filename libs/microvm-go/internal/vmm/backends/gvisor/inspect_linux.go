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

package gvisor

import (
	"bytes"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/jail"
	"github.com/snapflowio/microvm-go/internal/jail/scopes"
	"github.com/snapflowio/microvm-go/internal/vmm"
	"golang.org/x/sys/unix"
)

const (
	processStatusFile        = "status"
	processCommandFile       = "cmdline"
	processUserNamespace     = "ns/user"
	processMountNamespace    = "ns/mnt"
	processSelf              = "self"
	statusUserField          = "Uid"
	statusGroupField         = "Gid"
	statusSupplementaryField = "Groups"
	statusPrivilegesField    = "NoNewPrivs"
	statusFilterField        = "Seccomp"
	statusCapabilitiesField  = "CapEff"
	statusBoundingField      = "CapBnd"
	privilegesRefused        = "1"
	filterActive             = "2"
	kernelProcessName        = "runsc-sandbox"
	fileProcessName          = "runsc-gofer"
	numberBase               = 10
	identityBits             = 32
	capabilityBase           = 16
	capabilityBits           = 64
)

var _ vmm.ConfinementInspector = Backend{}

type processConfinement struct {
	name           string
	status         map[string]string
	ownUsers       bool
	ownFilesystems bool
}

func (b Backend) InspectConfinement(process vmm.Process, identity jail.Identity) error {
	processes, err := scopes.ScopeProcesses(process.PID)
	if err != nil {
		return err
	}
	found := make(map[string]bool)
	for _, pid := range processes {
		confinement, err := readConfinement(pid)
		if errors.Is(err, fs.ErrNotExist) || errors.Is(err, unix.ESRCH) {
			continue
		}
		if err != nil {
			return err
		}
		if err := confinement.check(identity); err != nil {
			if err := confirmFailure(process.PID, pid, err); err != nil {
				return fmt.Errorf("sandbox process %d (%s): %w", pid, confinement.name, err)
			}
			continue
		}
		found[confinement.name] = true
	}
	return requireProcesses(found)
}

func requireProcesses(found map[string]bool) error {
	for _, name := range []string{kernelProcessName, fileProcessName} {
		if !found[name] {
			return fmt.Errorf("the sandbox has no %s process", name)
		}
	}
	return nil
}

func confirmFailure(sandbox, pid int, failure error) error {
	processes, err := scopes.ScopeProcesses(sandbox)
	if err != nil {
		return fmt.Errorf("check again whether the process belongs to the sandbox: %w", err)
	}
	if !slices.Contains(processes, pid) {
		return nil
	}
	return failure
}

func breach(reason string) error {
	return fmt.Errorf("%w: %s", microvm.ErrConfinementViolated, reason)
}

func readConfinement(pid int) (processConfinement, error) {
	directory := filepath.Join(processDirectory, strconv.Itoa(pid))
	status, err := os.ReadFile(filepath.Join(directory, processStatusFile))
	if err != nil {
		return processConfinement{}, fmt.Errorf("read the sandbox process status: %w", err)
	}
	command, err := os.ReadFile(filepath.Join(directory, processCommandFile))
	if err != nil {
		return processConfinement{}, fmt.Errorf("read the sandbox process command: %w", err)
	}
	ownUsers, err := separateNamespace(directory, processUserNamespace)
	if err != nil {
		return processConfinement{}, err
	}
	ownFilesystems, err := separateNamespace(directory, processMountNamespace)
	if err != nil {
		return processConfinement{}, err
	}
	name, _, _ := bytes.Cut(command, []byte{0})
	return processConfinement{
		name: string(name), status: statusFields(string(status)), ownUsers: ownUsers, ownFilesystems: ownFilesystems,
	}, nil
}

func statusFields(status string) map[string]string {
	fields := make(map[string]string)
	for line := range strings.Lines(status) {
		if name, value, found := strings.Cut(line, ":"); found {
			fields[name] = strings.TrimSpace(value)
		}
	}
	return fields
}

func separateNamespace(directory, namespace string) (bool, error) {
	theirs, err := os.Readlink(filepath.Join(directory, namespace))
	if err != nil {
		return false, fmt.Errorf("read the sandbox namespace: %w", err)
	}
	ours, err := os.Readlink(filepath.Join(processDirectory, processSelf, namespace))
	if err != nil {
		return false, fmt.Errorf("read the machine namespace: %w", err)
	}
	return theirs != ours, nil
}

func (confinement processConfinement) check(identity jail.Identity) error {
	if err := confinement.checkIdentity(identity); err != nil {
		return err
	}
	if confinement.status[statusPrivilegesField] != privilegesRefused {
		return breach("may gain privileges")
	}
	if !confinement.ownFilesystems {
		return breach("sees the file systems of the machine")
	}
	if confinement.filterRequired() && confinement.status[statusFilterField] != filterActive {
		return breach("runs without a system call filter")
	}
	if confinement.ownUsers {
		return nil
	}
	for _, field := range []string{statusCapabilitiesField, statusBoundingField} {
		capabilities, err := strconv.ParseUint(confinement.status[field], capabilityBase, capabilityBits)
		if err != nil {
			return fmt.Errorf("parse the capabilities %q: %w", confinement.status[field], err)
		}
		if capabilities != 0 {
			return breach("holds capabilities on the machine")
		}
	}
	return nil
}

func (confinement processConfinement) filterRequired() bool {
	return confinement.name == kernelProcessName || confinement.name == fileProcessName
}

func (confinement processConfinement) checkIdentity(identity jail.Identity) error {
	ids := slices.Concat(
		strings.Fields(confinement.status[statusUserField]),
		strings.Fields(confinement.status[statusGroupField]),
		strings.Fields(confinement.status[statusSupplementaryField]),
	)
	if len(ids) == 0 {
		return errors.New("has no readable identity")
	}
	for _, id := range ids {
		number, err := strconv.ParseUint(id, numberBase, identityBits)
		if err != nil {
			return fmt.Errorf("parse the identity %q: %w", id, err)
		}
		if number < uint64(identity.UID) || number >= uint64(identity.UID)+uint64(jail.IdentityRange) {
			return breach(fmt.Sprintf("runs as %d, outside the identities of its sandbox", number))
		}
	}
	return nil
}
