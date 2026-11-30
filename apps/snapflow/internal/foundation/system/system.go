// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package system

import (
	"bytes"
	"context"
	"embed"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path"
	"path/filepath"

	"github.com/snapflowio/common-go/pkg/atomicfile"
	"github.com/snapflowio/microvm-go/jail"
	"github.com/snapflowio/snapflow/internal/foundation/systemd"
)

const (
	ServiceUnit     = "snapflow.service"
	UpdateUnit      = "snapflow-update.service"
	UpdateTimerUnit = "snapflow-update.timer"
	VMSliceUnit     = jail.Slice
)

const (
	unitDirectory = "/etc/systemd/system"
	fileMode      = 0o644
	directoryMode = 0o755
	sysctlFile    = "/etc/sysctl.d/60-snapflow.conf"
	tmpfilesFile  = "/etc/tmpfiles.d/snapflow.conf"
)

//go:embed files
var files embed.FS

type installedFile struct {
	source      string
	destination string
}

func installedFiles() []installedFile {
	return []installedFile{
		{source: ServiceUnit, destination: path.Join(unitDirectory, ServiceUnit)},
		{source: UpdateUnit, destination: path.Join(unitDirectory, UpdateUnit)},
		{source: UpdateTimerUnit, destination: path.Join(unitDirectory, UpdateTimerUnit)},
		{source: VMSliceUnit, destination: path.Join(unitDirectory, VMSliceUnit)},
		{source: "snapflow-tmpfiles.conf", destination: tmpfilesFile},
		{source: "60-snapflow.conf", destination: sysctlFile},
	}
}

func Run(ctx context.Context, stdout, stderr io.Writer, name string, arguments ...string) error {
	command := exec.CommandContext(ctx, name, arguments...)
	command.Stdout = stdout
	command.Stderr = stderr
	if err := command.Run(); err != nil {
		return fmt.Errorf("run %s: %w", name, err)
	}
	return nil
}

func Install(ctx context.Context, stdout, stderr io.Writer) error {
	changed := false
	for _, file := range installedFiles() {
		updated, err := installFile(file)
		if err != nil {
			return err
		}
		changed = changed || updated
	}
	if !changed {
		return nil
	}
	if err := systemd.Reload(ctx); err != nil {
		return fmt.Errorf("apply Snapflow system files: %w", err)
	}
	commands := [][]string{
		{"systemd-tmpfiles", "--create", tmpfilesFile},
		{"sysctl", "--load=" + sysctlFile},
	}
	for _, command := range commands {
		if err := Run(ctx, stdout, stderr, command[0], command[1:]...); err != nil {
			return fmt.Errorf("apply Snapflow system files: %w", err)
		}
	}
	return nil
}

func Remove(ctx context.Context) ([]string, error) {
	removed := []string{}
	for _, file := range installedFiles() {
		destination := file.destination
		err := os.Remove(destination)
		if errors.Is(err, os.ErrNotExist) {
			continue
		}
		if err != nil {
			return removed, fmt.Errorf("remove %s: %w", destination, err)
		}
		removed = append(removed, destination)
	}
	if err := systemd.Reload(ctx); err != nil {
		return removed, fmt.Errorf("reload systemd after removing Snapflow units: %w", err)
	}
	return removed, nil
}

func installFile(file installedFile) (bool, error) {
	contents, err := files.ReadFile(path.Join("files", file.source))
	if err != nil {
		return false, fmt.Errorf("read embedded %s: %w", file.source, err)
	}
	destination := file.destination
	current, err := os.ReadFile(destination)
	if err == nil && bytes.Equal(current, contents) {
		return false, nil
	}
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return false, fmt.Errorf("read %s: %w", destination, err)
	}
	if err := os.MkdirAll(filepath.Dir(destination), directoryMode); err != nil {
		return false, fmt.Errorf("create %s: %w", filepath.Dir(destination), err)
	}
	if err := atomicfile.WriteFile(destination, contents, fileMode); err != nil {
		return false, fmt.Errorf("write %s: %w", destination, err)
	}
	return true, nil
}
