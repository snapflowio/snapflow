// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package guestenv

import (
	"os"
	"path/filepath"
	"slices"
	"strings"
	"syscall"
)

const (
	imageDefaultDirectory = "/"
	ownerSearchBit        = 0o100
	groupSearchBit        = 0o010
	otherSearchBit        = 0o001
)

func WorkDir(user User) string {
	process, err := user.Container.process()
	if err != nil {
		return imageDefaultDirectory
	}
	dir := imageDefaultDirectory
	if err := user.Container.Enter(func() error {
		dir = user.workDir(process.Workdir)
		return nil
	}); err != nil {
		return imageDefaultDirectory
	}
	return dir
}

func HomeDir(user User) string {
	dir := imageDefaultDirectory
	if err := user.Container.Enter(func() error {
		if user.canEnter(user.Home) {
			dir = user.Home
		}
		return nil
	}); err != nil {
		return imageDefaultDirectory
	}
	return dir
}

func CommandDir(requested *string, user User) string {
	if requested != nil && strings.TrimSpace(*requested) != "" {
		return *requested
	}
	return WorkDir(user)
}

func (u User) workDir(configured string) string {
	if configured != "" && configured != imageDefaultDirectory && u.canEnter(configured) {
		return configured
	}
	if u.canEnter(u.Home) {
		return u.Home
	}
	return imageDefaultDirectory
}

func (u User) canEnter(dir string) bool {
	if !filepath.IsAbs(dir) {
		return false
	}
	for current := filepath.Clean(dir); ; current = filepath.Dir(current) {
		if !u.canSearch(current) {
			return false
		}
		if parent := filepath.Dir(current); parent == current {
			return true
		}
	}
}

func (u User) canSearch(dir string) bool {
	info, err := os.Stat(dir)
	if err != nil || !info.IsDir() {
		return false
	}
	if u.IsRoot() {
		return true
	}
	stat, ok := info.Sys().(*syscall.Stat_t)
	if !ok {
		return false
	}
	mode := uint32(info.Mode().Perm())
	switch {
	case stat.Uid == u.UID:
		return mode&ownerSearchBit != 0
	case stat.Gid == u.GID || slices.Contains(u.Groups, stat.Gid):
		return mode&groupSearchBit != 0
	default:
		return mode&otherSearchBit != 0
	}
}
