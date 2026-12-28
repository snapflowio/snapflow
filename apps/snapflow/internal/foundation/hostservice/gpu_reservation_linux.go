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
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"strings"

	"github.com/snapflowio/common-go/pkg/atomicfile"
)

const (
	transientUnitCommand = "systemd-run"
	appliedSuffix        = ".applied"
	unappliedMarker      = "pending"
)

func gpuReservation() installedFile {
	return installedFile{source: "snapflow-gpu.conf", destination: "/etc/modprobe.d/snapflow-gpu.conf"}
}

func startupImageCommands() [][]string {
	return [][]string{
		{"update-initramfs", "-u", "-k", "all"},
		{"dracut", "--force", "--regenerate-all"},
		{"mkinitcpio", "--allpresets"},
	}
}

func ReserveGPUs(ctx context.Context, reserved bool) error {
	reservation := gpuReservation()
	var wanted []byte
	if reserved {
		contents, err := embeddedFiles.ReadFile(path.Join(embeddedFilesDirectory, reservation.source))
		if err != nil {
			return fmt.Errorf("read embedded %s: %w", reservation.source, err)
		}
		wanted = contents
	}
	applied := reservation.destination + appliedSuffix
	current, appliedErr := readOptional(applied)
	configured, configuredErr := readOptional(reservation.destination)
	if err := errors.Join(appliedErr, configuredErr); err != nil {
		return err
	}
	if bytes.Equal(current, wanted) && bytes.Equal(configured, wanted) {
		return nil
	}
	if err := writeOptional(applied, []byte(unappliedMarker)); err != nil {
		return err
	}
	if err := writeOptional(reservation.destination, wanted); err != nil {
		return err
	}
	if err := rebuildStartupImages(ctx); err != nil {
		return err
	}
	return writeOptional(applied, wanted)
}

func readOptional(name string) ([]byte, error) {
	contents, err := os.ReadFile(name)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return nil, fmt.Errorf("read %s: %w", name, err)
	}
	return contents, nil
}

func writeOptional(name string, contents []byte) error {
	if len(contents) == 0 {
		if err := os.Remove(name); err != nil && !errors.Is(err, os.ErrNotExist) {
			return fmt.Errorf("remove %s: %w", name, err)
		}
		return nil
	}
	if err := os.MkdirAll(filepath.Dir(name), directoryMode); err != nil {
		return fmt.Errorf("create %s: %w", filepath.Dir(name), err)
	}
	if err := atomicfile.WriteFile(name, contents, fileMode); err != nil {
		return fmt.Errorf("write %s: %w", name, err)
	}
	return nil
}

func rebuildStartupImages(ctx context.Context) error {
	for _, command := range startupImageCommands() {
		if _, err := exec.LookPath(command[0]); errors.Is(err, exec.ErrNotFound) {
			continue
		}
		arguments := append([]string{"--wait", "--collect", "--quiet", "--pipe"}, command...)
		output, err := exec.CommandContext(ctx, transientUnitCommand, arguments...).CombinedOutput()
		if err != nil {
			return fmt.Errorf("rebuild the startup image with %s: %w: %s", command[0], err, strings.TrimSpace(string(output)))
		}
		return nil
	}
	return nil
}
