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

package hcs

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"time"

	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"golang.org/x/sys/windows"
)

const diskLinkExtension = ".vhd"

type diskLinks struct {
	directory string
	disks     []Disk
}

func linkDisks(directory string, disks []Disk) (*diskLinks, error) {
	links := &diskLinks{directory: directory}
	if len(disks) == 0 {
		return links, nil
	}
	if err := os.MkdirAll(directory, fileio.PrivateDirectory); err != nil {
		return nil, fmt.Errorf("create the virtual disk directory: %w", err)
	}
	for index, disk := range disks {
		link := filepath.Join(directory, strconv.Itoa(index)+diskLinkExtension)
		if err := errors.Join(removeLink(link), os.Link(disk.Path, link)); err != nil {
			return nil, errors.Join(fmt.Errorf("link disk %s: %w", disk.Path, err), links.remove())
		}
		links.disks = append(links.disks, Disk{Path: link, ReadOnly: disk.ReadOnly})
	}
	return links, nil
}

func (l *diskLinks) remove() error {
	if len(l.disks) == 0 {
		return nil
	}
	var failures []error
	for _, disk := range l.disks {
		failures = append(failures, removeLink(disk.Path))
	}
	l.disks = nil
	return errors.Join(append(failures, removeLink(l.directory))...)
}

func (l *diskLinks) release(ctx context.Context) error {
	for _, disk := range l.disks {
		if err := awaitLinkRemoval(ctx, disk.Path); err != nil {
			return err
		}
	}
	l.disks = nil
	return removeLink(l.directory)
}

func awaitLinkRemoval(ctx context.Context, path string) error {
	ticker := time.NewTicker(releasePollInterval)
	defer ticker.Stop()
	for {
		err := os.Remove(path)
		if err == nil || errors.Is(err, os.ErrNotExist) {
			return nil
		}
		if !errors.Is(err, windows.ERROR_SHARING_VIOLATION) {
			return fmt.Errorf("remove a virtual disk link: %w", err)
		}
		select {
		case <-ctx.Done():
			return fmt.Errorf("virtual disk link %s is still in use by the stopped virtual machine: %w", path, context.Cause(ctx))
		case <-ticker.C:
		}
	}
}

func removeLink(path string) error {
	if err := os.Remove(path); err != nil && !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("remove a virtual disk link: %w", err)
	}
	return nil
}
