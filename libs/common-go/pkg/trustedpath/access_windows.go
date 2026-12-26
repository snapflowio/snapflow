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

package trustedpath

import (
	"errors"
	"fmt"
	"slices"
	"unsafe"

	"golang.org/x/sys/windows"
)

const (
	trustedAccountCount = 3
	trustedInstaller    = "S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464"
	shareAll            = windows.FILE_SHARE_READ | windows.FILE_SHARE_WRITE | windows.FILE_SHARE_DELETE
)

var errUntrustedAccess = errors.New("an untrusted Windows account has access")

func verifyAccess(path string, forbidden windows.ACCESS_MASK, accepted ...*windows.SID) error {
	descriptor, err := securityDescriptor(path)
	if err != nil {
		return fmt.Errorf("inspect trusted ownership for %q: %w", path, err)
	}
	return verifyDescriptor(path, descriptor, forbidden, accepted...)
}

func verifyDescriptor(
	path string, descriptor *windows.SECURITY_DESCRIPTOR, forbidden windows.ACCESS_MASK, accepted ...*windows.SID,
) error {
	trusted, err := trustedAccounts()
	if err != nil {
		return err
	}
	trusted = append(trusted, accepted...)
	owner, _, err := descriptor.Owner()
	if err != nil {
		return fmt.Errorf("read the owner of %q: %w", path, err)
	}
	if !isTrusted(owner, trusted) {
		return fmt.Errorf("trusted path %q must be owned by Administrators or the system, not %s: %w", path, owner, errUntrustedAccess)
	}
	access, _, err := descriptor.DACL()
	if err != nil {
		return fmt.Errorf("read the access list of %q: %w", path, err)
	}
	if access == nil {
		return fmt.Errorf("trusted path %q has no access list: %w", path, errUntrustedAccess)
	}
	for index := range uint32(access.AceCount) {
		if err := verifyEntry(access, index, trusted, forbidden); err != nil {
			return fmt.Errorf("trusted path %q: %w", path, err)
		}
	}
	return nil
}

func verifyEntry(access *windows.ACL, index uint32, trusted []*windows.SID, forbidden windows.ACCESS_MASK) error {
	var entry *windows.ACCESS_ALLOWED_ACE
	if err := windows.GetAce(access, index, &entry); err != nil {
		return fmt.Errorf("read access entry %d: %w", index, err)
	}
	if entry.Header.AceFlags&windows.INHERIT_ONLY_ACE != 0 || entry.Header.AceType == windows.ACCESS_DENIED_ACE_TYPE {
		return nil
	}
	if entry.Header.AceType != windows.ACCESS_ALLOWED_ACE_TYPE {
		return fmt.Errorf("access entry %d has unsupported type %d", index, entry.Header.AceType)
	}
	account := (*windows.SID)(unsafe.Pointer(&entry.SidStart))
	if entry.Mask&forbidden != 0 && !isTrusted(account, trusted) {
		return fmt.Errorf("%s holds access %#x that only administrators may have: %w", account, uint32(entry.Mask&forbidden), errUntrustedAccess)
	}
	return nil
}

func trustedAccounts() ([]*windows.SID, error) {
	accounts := make([]*windows.SID, 0, trustedAccountCount)
	for _, known := range []windows.WELL_KNOWN_SID_TYPE{windows.WinLocalSystemSid, windows.WinBuiltinAdministratorsSid} {
		account, err := windows.CreateWellKnownSid(known)
		if err != nil {
			return nil, fmt.Errorf("identify a trusted Windows account: %w", err)
		}
		accounts = append(accounts, account)
	}
	installer, err := windows.StringToSid(trustedInstaller)
	if err != nil {
		return nil, fmt.Errorf("identify the Windows installer account: %w", err)
	}
	return append(accounts, installer), nil
}

func isTrusted(account *windows.SID, trusted []*windows.SID) bool {
	return account != nil && slices.ContainsFunc(trusted, account.Equals)
}

func securityDescriptor(path string) (_ *windows.SECURITY_DESCRIPTOR, resultErr error) {
	name, err := windows.UTF16PtrFromString(path)
	if err != nil {
		return nil, err
	}
	handle, err := windows.CreateFile(
		name, windows.READ_CONTROL, shareAll, nil, windows.OPEN_EXISTING,
		windows.FILE_FLAG_BACKUP_SEMANTICS|windows.FILE_FLAG_OPEN_REPARSE_POINT, 0,
	)
	if err != nil {
		return nil, err
	}
	defer func() { resultErr = errors.Join(resultErr, windows.CloseHandle(handle)) }()
	return windows.GetSecurityInfo(
		handle, windows.SE_FILE_OBJECT, windows.OWNER_SECURITY_INFORMATION|windows.DACL_SECURITY_INFORMATION,
	)
}
