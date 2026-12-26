// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

//go:build windows

package hcs

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"unsafe"

	"github.com/gofrs/flock"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"golang.org/x/sys/windows"
)

const (
	virtualMachinesGroup = "S-1-5-83-0"
	sharedFileAccess     = windows.FILE_GENERIC_READ | windows.FILE_GENERIC_EXECUTE
)

func grantSharedRead(lockPath string, files []string, reader *windows.SID) error {
	return withSharedAccessLock(lockPath, func() error {
		for _, file := range files {
			if err := editSharedAccess(file, reader, windows.GRANT_ACCESS); err != nil {
				return fmt.Errorf("let the virtual machine read %s: %w", file, err)
			}
		}
		return nil
	})
}

func revokeSharedRead(lockPath string, files []string, reader *windows.SID) error {
	return withSharedAccessLock(lockPath, func() error {
		var failures []error
		for _, file := range files {
			err := editSharedAccess(file, reader, windows.REVOKE_ACCESS)
			if err != nil && !errors.Is(err, windows.ERROR_FILE_NOT_FOUND) {
				failures = append(failures, fmt.Errorf("revoke the virtual machine's read access to %s: %w", file, err))
			}
		}
		return errors.Join(failures...)
	})
}

func withSharedAccessLock(lockPath string, edit func() error) (returnErr error) {
	if err := os.MkdirAll(filepath.Dir(lockPath), fileio.PrivateDirectory); err != nil {
		return fmt.Errorf("create the shared file access lock directory: %w", err)
	}
	lock := flock.New(lockPath)
	if err := lock.Lock(); err != nil {
		return fmt.Errorf("lock the shared file access lists: %w", err)
	}
	defer func() {
		if err := lock.Unlock(); err != nil {
			returnErr = errors.Join(returnErr, fmt.Errorf("unlock the shared file access lists: %w", err))
		}
	}()
	return edit()
}

func editSharedAccess(file string, reader *windows.SID, mode windows.ACCESS_MODE) error {
	descriptor, err := windows.GetNamedSecurityInfo(file, windows.SE_FILE_OBJECT, windows.DACL_SECURITY_INFORMATION)
	if err != nil {
		return fmt.Errorf("read the access list: %w", err)
	}
	access, _, err := descriptor.DACL()
	if err != nil {
		return fmt.Errorf("read the access list: %w", err)
	}
	group, err := windows.StringToSid(virtualMachinesGroup)
	if err != nil {
		return fmt.Errorf("identify the virtual machines group: %w", err)
	}
	changes, err := sharedAccessChangesFor(access, group, reader, mode)
	if err != nil || len(changes) == 0 {
		return err
	}
	merged, err := windows.ACLFromEntries(changes, access)
	if err != nil {
		return fmt.Errorf("build the access list: %w", err)
	}
	if err := windows.SetNamedSecurityInfo(file, windows.SE_FILE_OBJECT, windows.DACL_SECURITY_INFORMATION, nil, nil, merged, nil); err != nil {
		return fmt.Errorf("write the access list: %w", err)
	}
	return nil
}

func sharedAccessChangesFor(access *windows.ACL, group, reader *windows.SID, mode windows.ACCESS_MODE) ([]windows.EXPLICIT_ACCESS, error) {
	var changes []windows.EXPLICIT_ACCESS
	var grouped, listed, readable bool
	for index := range uint32(access.AceCount) {
		var entry *windows.ACCESS_ALLOWED_ACE
		if err := windows.GetAce(access, index, &entry); err != nil {
			return nil, fmt.Errorf("read access entry %d: %w", index, err)
		}
		if entry.Header.AceType != windows.ACCESS_ALLOWED_ACE_TYPE {
			continue
		}
		account := (*windows.SID)(unsafe.Pointer(&entry.SidStart))
		switch {
		case account.Equals(group):
			grouped = true
		case account.Equals(reader):
			listed = true
			readable = readable || entry.Mask&sharedFileAccess == sharedFileAccess
		}
	}
	if grouped {
		changes = append(changes, trusteeAccess(group, windows.REVOKE_ACCESS, 0))
	}
	switch {
	case mode == windows.GRANT_ACCESS && !readable:
		changes = append(changes, trusteeAccess(reader, windows.GRANT_ACCESS, sharedFileAccess))
	case mode == windows.REVOKE_ACCESS && listed:
		changes = append(changes, trusteeAccess(reader, windows.REVOKE_ACCESS, 0))
	}
	return changes, nil
}

func trusteeAccess(account *windows.SID, mode windows.ACCESS_MODE, permissions windows.ACCESS_MASK) windows.EXPLICIT_ACCESS {
	return windows.EXPLICIT_ACCESS{
		AccessPermissions: permissions,
		AccessMode:        mode,
		Inheritance:       windows.NO_INHERITANCE,
		Trustee: windows.TRUSTEE{
			TrusteeForm:  windows.TRUSTEE_IS_SID,
			TrusteeValue: windows.TrusteeValueFromSID(account),
		},
	}
}
