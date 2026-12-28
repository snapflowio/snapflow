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
	"unsafe"

	"golang.org/x/sys/windows"
)

const (
	kernelLibrary          = "kernel32.dll"
	jobMembershipProcedure = "IsProcessInJob"
	changeNotifyPrivilege  = "SeChangeNotifyPrivilege"
	lowIntegrityLevel      = 0x1000
)

var errNotConfined = errors.New("the network process is not confined")

func verifyConfinement(processID int, job windows.Handle, account *windows.SID) (returnErr error) {
	process, err := windows.OpenProcess(windows.PROCESS_QUERY_LIMITED_INFORMATION, false, uint32(processID))
	if err != nil {
		return fmt.Errorf("open the network process to inspect it: %w", err)
	}
	defer func() { returnErr = errors.Join(returnErr, windows.CloseHandle(process)) }()
	var token windows.Token
	if err := windows.OpenProcessToken(process, windows.TOKEN_QUERY, &token); err != nil {
		return fmt.Errorf("open the network process token: %w", err)
	}
	defer func() { returnErr = errors.Join(returnErr, token.Close()) }()
	return errors.Join(
		verifyJobMembership(process, job),
		verifyJobLimits(job),
		verifyAccount(token, account),
		verifyIntegrity(token),
		verifyGroups(token),
		verifyPrivileges(token),
	)
}

func verifyJobMembership(process, job windows.Handle) error {
	var member int32
	succeeded, _, callErr := windows.NewLazySystemDLL(kernelLibrary).NewProc(jobMembershipProcedure).Call(
		uintptr(process), uintptr(job), uintptr(unsafe.Pointer(&member)),
	)
	if succeeded == 0 {
		return fmt.Errorf("check the network process job: %w", callErr)
	}
	if member == 0 {
		return fmt.Errorf("%w: it runs outside its job object", errNotConfined)
	}
	return nil
}

func verifyJobLimits(job windows.Handle) error {
	var limits windows.JOBOBJECT_EXTENDED_LIMIT_INFORMATION
	if err := windows.QueryInformationJobObject(
		job, windows.JobObjectExtendedLimitInformation, uintptr(unsafe.Pointer(&limits)), uint32(unsafe.Sizeof(limits)), nil,
	); err != nil {
		return fmt.Errorf("read the network process job limits: %w", err)
	}
	basic := limits.BasicLimitInformation
	if basic.LimitFlags&jobLimits != jobLimits || basic.ActiveProcessLimit != processLimit || limits.JobMemoryLimit != memoryLimitBytes {
		return fmt.Errorf("%w: its job does not hold the process, memory and kill-on-close limits", errNotConfined)
	}
	var interfaces windows.JOBOBJECT_BASIC_UI_RESTRICTIONS
	if err := windows.QueryInformationJobObject(
		job, windows.JobObjectBasicUIRestrictions, uintptr(unsafe.Pointer(&interfaces)), uint32(unsafe.Sizeof(interfaces)), nil,
	); err != nil {
		return fmt.Errorf("read the network process interface limits: %w", err)
	}
	if interfaces.UIRestrictionsClass&deniedInterfaces != deniedInterfaces {
		return fmt.Errorf("%w: its job does not block the desktop, clipboard and system settings", errNotConfined)
	}
	return nil
}

func verifyAccount(token windows.Token, account *windows.SID) error {
	user, err := token.GetTokenUser()
	if err != nil {
		return fmt.Errorf("identify the network process account: %w", err)
	}
	if !user.User.Sid.Equals(account) || user.User.Sid.IsWellKnown(windows.WinLocalSystemSid) {
		return fmt.Errorf("%w: it runs as %s instead of %s", errNotConfined, user.User.Sid, account)
	}
	parent, err := windows.GetCurrentProcessToken().GetTokenUser()
	if err != nil {
		return fmt.Errorf("identify the current Windows account: %w", err)
	}
	if parent.User.Sid.IsWellKnown(windows.WinLocalSystemSid) && !user.User.Sid.IsWellKnown(windows.WinLocalServiceSid) {
		return fmt.Errorf("%w: it runs as %s instead of LocalService", errNotConfined, user.User.Sid)
	}
	return nil
}

func verifyIntegrity(token windows.Token) error {
	information, err := tokenInformation(token, windows.TokenIntegrityLevel)
	if err != nil {
		return fmt.Errorf("read the network process integrity level: %w", err)
	}
	level := (*windows.Tokenmandatorylabel)(unsafe.Pointer(unsafe.SliceData(information))).Label.Sid
	count := uint32(level.SubAuthorityCount())
	if count == 0 || level.SubAuthority(count-1) > lowIntegrityLevel {
		return fmt.Errorf("%w: it runs above low integrity (%s)", errNotConfined, level)
	}
	return nil
}

func verifyGroups(token windows.Token) error {
	groups, err := token.GetTokenGroups()
	if err != nil {
		return fmt.Errorf("read the network process groups: %w", err)
	}
	privileged, err := privilegedGroups()
	if err != nil {
		return err
	}
	for _, group := range groups.AllGroups() {
		for _, candidate := range privileged {
			if group.Sid.Equals(candidate) && group.Attributes&windows.SE_GROUP_USE_FOR_DENY_ONLY == 0 {
				return fmt.Errorf("%w: group %s still grants access", errNotConfined, candidate)
			}
		}
	}
	return nil
}

func verifyPrivileges(token windows.Token) error {
	name, err := windows.UTF16PtrFromString(changeNotifyPrivilege)
	if err != nil {
		return err
	}
	var allowed windows.LUID
	if err := windows.LookupPrivilegeValue(nil, name, &allowed); err != nil {
		return fmt.Errorf("identify %s: %w", changeNotifyPrivilege, err)
	}
	information, err := tokenInformation(token, windows.TokenPrivileges)
	if err != nil {
		return fmt.Errorf("read the network process privileges: %w", err)
	}
	privileges := (*windows.Tokenprivileges)(unsafe.Pointer(unsafe.SliceData(information)))
	for _, privilege := range privileges.AllPrivileges() {
		if privilege.Luid != allowed {
			return fmt.Errorf("%w: it holds privilege %d:%d beyond %s", errNotConfined,
				privilege.Luid.HighPart, privilege.Luid.LowPart, changeNotifyPrivilege)
		}
	}
	return nil
}

func tokenInformation(token windows.Token, class uint32) ([]byte, error) {
	var size uint32
	err := windows.GetTokenInformation(token, class, nil, 0, &size)
	if !errors.Is(err, windows.ERROR_INSUFFICIENT_BUFFER) {
		return nil, err
	}
	information := make([]byte, size)
	if err := windows.GetTokenInformation(token, class, unsafe.SliceData(information), size, &size); err != nil {
		return nil, err
	}
	return information, nil
}
