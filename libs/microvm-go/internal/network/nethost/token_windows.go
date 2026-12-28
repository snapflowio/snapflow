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

//go:build windows

package nethost

import (
	"errors"
	"fmt"
	"os"
	"runtime"
	"syscall"
	"unsafe"

	"golang.org/x/sys/windows"
)

const (
	advancedLibrary          = "advapi32.dll"
	logonProcedure           = "LogonUserW"
	restrictProcedure        = "CreateRestrictedToken"
	serviceAccount           = "LocalService"
	serviceAuthority         = "NT AUTHORITY"
	logonTypeService         = 5
	logonProviderDefault     = 0
	disableMaximumPrivileges = 1
	baseTokenRights          = windows.TOKEN_DUPLICATE | windows.TOKEN_ASSIGN_PRIMARY | windows.TOKEN_QUERY | windows.TOKEN_ADJUST_DEFAULT
)

type tokenOwner struct {
	Owner *windows.SID
}

type tokenDefaultAccess struct {
	DACL *windows.ACL
}

type identity struct {
	token   windows.Token
	account *windows.SID
}

func restrictedIdentity() (_ identity, returnErr error) {
	base, err := baseToken()
	if err != nil {
		return identity{}, err
	}
	defer func() { returnErr = errors.Join(returnErr, base.Close()) }()
	user, err := base.GetTokenUser()
	if err != nil {
		return identity{}, fmt.Errorf("identify the network process account: %w", err)
	}
	account, err := user.User.Sid.Copy()
	if err != nil {
		return identity{}, fmt.Errorf("copy the network process account: %w", err)
	}
	restricted, err := restrictToken(base)
	if err != nil {
		return identity{}, err
	}
	if err := errors.Join(lowerIntegrity(restricted), ownObjects(restricted, account)); err != nil {
		return identity{}, errors.Join(err, restricted.Close())
	}
	return identity{token: restricted, account: account}, nil
}

func baseToken() (windows.Token, error) {
	user, err := windows.GetCurrentProcessToken().GetTokenUser()
	if err != nil {
		return 0, fmt.Errorf("identify the current Windows account: %w", err)
	}
	if user.User.Sid.IsWellKnown(windows.WinLocalSystemSid) {
		return logOnServiceAccount()
	}
	var own windows.Token
	if err := windows.OpenProcessToken(windows.CurrentProcess(), baseTokenRights, &own); err != nil {
		return 0, fmt.Errorf("open the current process token: %w", err)
	}
	return own, nil
}

func logOnServiceAccount() (windows.Token, error) {
	name, err := windows.UTF16PtrFromString(serviceAccount)
	if err != nil {
		return 0, err
	}
	authority, err := windows.UTF16PtrFromString(serviceAuthority)
	if err != nil {
		return 0, err
	}
	var token windows.Token
	succeeded, _, callErr := windows.NewLazySystemDLL(advancedLibrary).NewProc(logonProcedure).Call(
		uintptr(unsafe.Pointer(name)), uintptr(unsafe.Pointer(authority)), 0,
		logonTypeService, logonProviderDefault, uintptr(unsafe.Pointer(&token)),
	)
	if succeeded == 0 {
		return 0, fmt.Errorf("log on the LocalService account: %w", callErr)
	}
	return token, nil
}

func privilegedGroups() ([]*windows.SID, error) {
	kinds := []windows.WELL_KNOWN_SID_TYPE{windows.WinBuiltinAdministratorsSid, windows.WinBuiltinHyperVAdminsSid}
	groups := make([]*windows.SID, 0, len(kinds))
	for _, kind := range kinds {
		group, err := windows.CreateWellKnownSid(kind)
		if err != nil {
			return nil, fmt.Errorf("identify a privileged group: %w", err)
		}
		groups = append(groups, group)
	}
	return groups, nil
}

func restrictToken(base windows.Token) (windows.Token, error) {
	groups, err := privilegedGroups()
	if err != nil {
		return 0, err
	}
	disabled := make([]windows.SIDAndAttributes, 0, len(groups))
	for _, group := range groups {
		disabled = append(disabled, windows.SIDAndAttributes{Sid: group})
	}
	var restricted windows.Token
	succeeded, _, callErr := windows.NewLazySystemDLL(advancedLibrary).NewProc(restrictProcedure).Call(
		uintptr(base), disableMaximumPrivileges,
		uintptr(len(disabled)), uintptr(unsafe.Pointer(unsafe.SliceData(disabled))),
		0, 0, 0, 0, uintptr(unsafe.Pointer(&restricted)),
	)
	runtime.KeepAlive(disabled)
	if succeeded == 0 {
		return 0, fmt.Errorf("restrict the network process token: %w", callErr)
	}
	return restricted, nil
}

func lowerIntegrity(token windows.Token) error {
	level, err := windows.CreateWellKnownSid(windows.WinLowLabelSid)
	if err != nil {
		return fmt.Errorf("identify the low integrity level: %w", err)
	}
	label := windows.Tokenmandatorylabel{Label: windows.SIDAndAttributes{Sid: level, Attributes: windows.SE_GROUP_INTEGRITY}}
	if err := windows.SetTokenInformation(token, windows.TokenIntegrityLevel, (*byte)(unsafe.Pointer(&label)), label.Size()); err != nil {
		return fmt.Errorf("lower the network process integrity level: %w", err)
	}
	return nil
}

func ownObjects(token windows.Token, account *windows.SID) error {
	system, err := windows.CreateWellKnownSid(windows.WinLocalSystemSid)
	if err != nil {
		return fmt.Errorf("identify the LocalSystem account: %w", err)
	}
	owners := []*windows.SID{account, system}
	entries := make([]windows.EXPLICIT_ACCESS, 0, len(owners))
	for _, owner := range owners {
		entries = append(entries, accountAccess(owner, windows.GENERIC_ALL))
	}
	access, err := windows.ACLFromEntries(entries, nil)
	if err != nil {
		return fmt.Errorf("build the default access list of the network process: %w", err)
	}
	owner := tokenOwner{Owner: account}
	if err := windows.SetTokenInformation(token, windows.TokenOwner, (*byte)(unsafe.Pointer(&owner)), uint32(unsafe.Sizeof(owner))); err != nil {
		return fmt.Errorf("make the network process account own its objects: %w", err)
	}
	defaults := tokenDefaultAccess{DACL: access}
	if err := windows.SetTokenInformation(token, windows.TokenDefaultDacl, (*byte)(unsafe.Pointer(&defaults)), uint32(unsafe.Sizeof(defaults))); err != nil {
		return fmt.Errorf("set the default access list of the network process: %w", err)
	}
	return nil
}

func accountAccess(account *windows.SID, rights windows.ACCESS_MASK) windows.EXPLICIT_ACCESS {
	return windows.EXPLICIT_ACCESS{
		AccessPermissions: rights,
		AccessMode:        windows.SET_ACCESS,
		Trustee: windows.TRUSTEE{
			TrusteeForm: windows.TRUSTEE_IS_SID, TrusteeType: windows.TRUSTEE_IS_USER,
			TrusteeValue: windows.TrusteeValueFromSID(account),
		},
	}
}

func (id identity) attributes() *syscall.SysProcAttr {
	return &syscall.SysProcAttr{
		Token: syscall.Token(id.token), HideWindow: true,
		CreationFlags: windows.CREATE_NEW_PROCESS_GROUP | windows.DETACHED_PROCESS,
	}
}

func (id identity) allowExecutable(executable string) error {
	user, err := windows.GetCurrentProcessToken().GetTokenUser()
	if err != nil {
		return fmt.Errorf("identify the current Windows account: %w", err)
	}
	if user.User.Sid.Equals(id.account) {
		return nil
	}
	descriptor, err := windows.GetNamedSecurityInfo(executable, windows.SE_FILE_OBJECT, windows.DACL_SECURITY_INFORMATION)
	if err != nil {
		return fmt.Errorf("read the access list of %s: %w", executable, err)
	}
	current, _, err := descriptor.DACL()
	if err != nil {
		return fmt.Errorf("read the access list of %s: %w", executable, err)
	}
	extended, err := windows.ACLFromEntries([]windows.EXPLICIT_ACCESS{
		accountAccess(id.account, windows.GENERIC_READ|windows.GENERIC_EXECUTE),
	}, current)
	if err != nil {
		return fmt.Errorf("extend the access list of %s: %w", executable, err)
	}
	if err := windows.SetNamedSecurityInfo(executable, windows.SE_FILE_OBJECT, windows.DACL_SECURITY_INFORMATION, nil, nil, extended, nil); err != nil {
		return fmt.Errorf("let the network process account run %s: %w", executable, err)
	}
	return nil
}

func currentExecutable() (string, error) {
	executable, err := os.Executable()
	if err != nil {
		return "", fmt.Errorf("resolve the running executable: %w", err)
	}
	return executable, nil
}
