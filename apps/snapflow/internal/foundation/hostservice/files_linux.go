// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package hostservice

import (
	"bytes"
	"context"
	"embed"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"os/exec"
	"path"
	"path/filepath"

	"github.com/snapflowio/common-go/pkg/atomicfile"
	"github.com/snapflowio/microvm-go"
)

const (
	ServiceUnit     = "snapflow.service"
	UpdateUnit      = "snapflow-update.service"
	UpdateTimerUnit = "snapflow-update.timer"
)

const (
	unitDirectory = "/etc/systemd/system"
	fileMode      = 0o644
	directoryMode = 0o755
	sysctlFile    = "/etc/sysctl.d/60-snapflow.conf"
	tmpfilesFile  = "/etc/tmpfiles.d/snapflow.conf"

	serviceSettingsDirectory = unitDirectory + "/" + ServiceUnit + ".d"

	embeddedFilesDirectory = "files"
)

//go:embed files
var embeddedFiles embed.FS

func WorkloadUnits() []string {
	return []string{microvm.SystemdSlice}
}

type installedFile struct {
	source      string
	destination string
}

func installedFiles() []installedFile {
	return []installedFile{
		{source: ServiceUnit, destination: path.Join(unitDirectory, ServiceUnit)},
		{source: UpdateUnit, destination: path.Join(unitDirectory, UpdateUnit)},
		{source: UpdateTimerUnit, destination: path.Join(unitDirectory, UpdateTimerUnit)},
		{source: microvm.SystemdSlice, destination: path.Join(unitDirectory, microvm.SystemdSlice)},
		{source: "snapflow-tmpfiles.conf", destination: tmpfilesFile},
		kernelSettings(),
	}
}

func kernelSettings() installedFile {
	return installedFile{source: "60-snapflow.conf", destination: sysctlFile}
}

func gvisorUnit() installedFile {
	return installedFile{
		source: "snapflow-gvisor.conf", destination: path.Join(serviceSettingsDirectory, "50-gvisor.conf"),
	}
}

func ApplyIsolation(ctx context.Context, containers bool) (changed bool, err error) {
	changed, err = installGVisorUnit(containers)
	if err != nil || !changed {
		return false, err
	}
	return true, Reload(ctx)
}

func installGVisorUnit(wanted bool) (changed bool, err error) {
	unit := gvisorUnit()
	var contents []byte
	if wanted {
		if contents, err = embeddedFiles.ReadFile(path.Join(embeddedFilesDirectory, unit.source)); err != nil {
			return false, fmt.Errorf("read embedded %s: %w", unit.source, err)
		}
	}
	current, err := readOptional(unit.destination)
	if err != nil || bytes.Equal(current, contents) {
		return false, err
	}
	return true, writeOptional(unit.destination, contents)
}

func ApplyKernelSettings(ctx context.Context, stdout, stderr io.Writer) error {
	if err := installFile(kernelSettings()); err != nil {
		return err
	}
	if err := run(ctx, stdout, stderr, "sysctl", "--quiet", "--load="+sysctlFile); err != nil {
		return fmt.Errorf("apply Snapflow kernel settings: %w", err)
	}
	return nil
}

func run(ctx context.Context, stdout, stderr io.Writer, name string, arguments ...string) error {
	command := exec.CommandContext(ctx, name, arguments...)
	command.Stdout = stdout
	command.Stderr = stderr
	if err := command.Run(); err != nil {
		return fmt.Errorf("run %s: %w", name, err)
	}
	return nil
}

func InstallFiles(ctx context.Context, installation Installation, stdout, stderr io.Writer) error {
	for _, file := range installedFiles() {
		if err := installFile(file); err != nil {
			return err
		}
	}
	if _, err := installGVisorUnit(installation.ContainerIsolation); err != nil {
		return err
	}
	if err := Reload(ctx); err != nil {
		return fmt.Errorf("apply Snapflow system files: %w", err)
	}
	if err := run(ctx, stdout, stderr, "systemd-tmpfiles", "--create", tmpfilesFile); err != nil {
		return fmt.Errorf("apply Snapflow system files: %w", err)
	}
	return ApplyKernelSettings(ctx, stdout, stderr)
}

func RemoveFiles(ctx context.Context, _ Installation) ([]string, error) {
	removed := []string{}
	reservationErr := ReserveGPUs(ctx, false)
	for _, file := range append(installedFiles(), gvisorUnit()) {
		destination := file.destination
		err := os.Remove(destination)
		if errors.Is(err, os.ErrNotExist) {
			continue
		}
		if err != nil {
			return removed, errors.Join(reservationErr, fmt.Errorf("remove %s: %w", destination, err))
		}
		removed = append(removed, destination)
	}
	if err := os.Remove(serviceSettingsDirectory); err != nil && !errors.Is(err, fs.ErrNotExist) && !errors.Is(err, fs.ErrExist) {
		return removed, errors.Join(reservationErr, fmt.Errorf("remove %s: %w", serviceSettingsDirectory, err))
	}
	if err := Reload(ctx); err != nil {
		return removed, errors.Join(reservationErr, fmt.Errorf("reload systemd after removing Snapflow units: %w", err))
	}
	return removed, reservationErr
}

func installFile(file installedFile) error {
	contents, err := embeddedFiles.ReadFile(path.Join(embeddedFilesDirectory, file.source))
	if err != nil {
		return fmt.Errorf("read embedded %s: %w", file.source, err)
	}
	destination := file.destination
	current, err := os.ReadFile(destination)
	if err == nil && bytes.Equal(current, contents) {
		return nil
	}
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("read %s: %w", destination, err)
	}
	if err := os.MkdirAll(filepath.Dir(destination), directoryMode); err != nil {
		return fmt.Errorf("create %s: %w", filepath.Dir(destination), err)
	}
	if err := atomicfile.WriteFile(destination, contents, fileMode); err != nil {
		return fmt.Errorf("write %s: %w", destination, err)
	}
	return nil
}
