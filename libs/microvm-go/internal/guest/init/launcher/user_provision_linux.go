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

package launcher

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"slices"

	"github.com/moby/sys/user"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
	"github.com/snapflowio/microvm-go/internal/guest/init/process"
)

const (
	firstRegularID  = 1000
	lastRegularID   = 60000
	accountFileMode = 0o644
	homeMode        = 0o750
	homeRoot        = "/home"
	bashShell       = "/bin/bash"
	posixShell      = "/bin/sh"
	rootAccountName = "root"
)

var accountNamePattern = regexp.MustCompile(`^[a-z_][a-z0-9_-]{0,31}$`)

type accountFiles struct {
	users string
	group string
	home  string
	chown func(path string, uid, gid int) error
}

func systemAccountFiles() accountFiles {
	return accountFiles{
		users: "/etc/passwd",
		group: "/etc/group",
		home:  homeRoot,
		chown: os.Chown,
	}
}

func ensureWorkloadUser(name string, files accountFiles) error {
	if !accountNamePattern.MatchString(name) {
		return nil
	}
	users, err := user.ParsePasswdFile(files.users)
	if err != nil && !errors.Is(err, fs.ErrNotExist) {
		return fmt.Errorf("read %s: %w", files.users, err)
	}
	for _, account := range users {
		if account.Name == name {
			return nil
		}
	}
	groups, err := user.ParseGroupFile(files.group)
	if err != nil && !errors.Is(err, fs.ErrNotExist) {
		return fmt.Errorf("read %s: %w", files.group, err)
	}
	uid, gid, newGroup, home, err := accountIdentity(name, users, groups, files.home)
	if err != nil {
		return err
	}
	if err := writeAccount(files, name, uid, gid, newGroup, home); err != nil {
		return err
	}
	if err := os.MkdirAll(home, homeMode); err != nil {
		return fmt.Errorf("create home for %s: %w", name, err)
	}
	if err := files.chown(home, uid, gid); err != nil {
		return fmt.Errorf("assign home of %s: %w", name, err)
	}
	logging.Log("provisioned workload user %s uid=%d gid=%d", name, uid, gid)
	return nil
}

func writeAccount(files accountFiles, name string, uid, gid int, newGroup bool, home string) error {
	written := []string{files.users}
	if newGroup {
		if err := appendAccountLine(files.group, fmt.Sprintf("%s:x:%d:", name, gid)); err != nil {
			return err
		}
		written = append(written, files.group)
	}
	userLine := fmt.Sprintf("%s:x:%d:%d::%s:%s", name, uid, gid, home, loginShell())
	if err := appendAccountLine(files.users, userLine); err != nil {
		return err
	}
	if err := fileio.SyncPaths(written...); err != nil {
		return fmt.Errorf("sync account files: %w", err)
	}
	return nil
}

func accountIdentity(name string, users []user.User, groups []user.Group, homeDirectory string) (int, int, bool, string, error) {
	if name == rootAccountName {
		hasGroup := slices.ContainsFunc(groups, func(group user.Group) bool { return group.Gid == 0 })
		return 0, 0, !hasGroup, process.RootHome, nil
	}
	uid, gid, newGroup, err := workloadIDs(name, users, groups)
	return uid, gid, newGroup, filepath.Join(homeDirectory, name), err
}

func workloadIDs(name string, users []user.User, groups []user.Group) (int, int, bool, error) {
	groupIndex := slices.IndexFunc(groups, func(group user.Group) bool { return group.Name == name })
	if groupIndex < 0 {
		id, err := firstFreeID(users, groups)
		return id, id, true, err
	}
	gid := groups[groupIndex].Gid
	if !slices.ContainsFunc(users, func(account user.User) bool { return account.Uid == gid }) {
		return gid, gid, false, nil
	}
	uid, err := firstFreeID(users, groups)
	return uid, gid, false, err
}

func firstFreeID(users []user.User, groups []user.Group) (int, error) {
	taken := make(map[int]struct{}, len(users)+len(groups))
	for _, account := range users {
		taken[account.Uid] = struct{}{}
	}
	for _, group := range groups {
		taken[group.Gid] = struct{}{}
	}
	for id := firstRegularID; id <= lastRegularID; id++ {
		if _, used := taken[id]; !used {
			return id, nil
		}
	}
	return 0, errors.New("no free user identifier for the workload user")
}

func loginShell() string {
	if _, err := os.Stat(bashShell); err == nil {
		return bashShell
	}
	return posixShell
}

func appendAccountLine(path, line string) error {
	existing, err := os.ReadFile(path)
	if err != nil && !errors.Is(err, fs.ErrNotExist) {
		return fmt.Errorf("read %s: %w", path, err)
	}
	if len(existing) > 0 && existing[len(existing)-1] != '\n' {
		existing = append(existing, '\n')
	}
	if err := fileio.WriteAtomic(path, append(existing, line+"\n"...), accountFileMode); err != nil {
		return fmt.Errorf("write %s: %w", path, err)
	}
	return nil
}

const workdirMode = 0o755
