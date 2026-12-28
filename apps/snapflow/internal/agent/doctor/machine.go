// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package doctor

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"

	"github.com/snapflowio/common-go/pkg/diskspace"
)

const (
	minimumStorageBytes = 10 * bytesPerGiB
	bytesPerGiB         = 1024 * 1024 * 1024
	storageRemediation  = "free at least 10 GiB on the filesystem that holds the runtime data directory"
)

func CheckMachine(ctx context.Context, cfg DiagnoseConfig) Diagnosis {
	report := newDiagnosis(cfg)
	report.checkMachine(ctx, cfg.Config)
	return report
}

func storage(path string) (string, error) {
	candidate, err := existingAncestor(filepath.Clean(path))
	if err != nil {
		return "", err
	}
	available, err := diskspace.Available(candidate)
	if err != nil {
		return "", fmt.Errorf("inspect filesystem %s: %w", candidate, err)
	}
	if available < minimumStorageBytes {
		return "", fmt.Errorf("%s free on %s; at least %s required",
			formatGiB(available), candidate, formatGiB(minimumStorageBytes))
	}
	return fmt.Sprintf("%s free on %s", formatGiB(available), candidate), nil
}

func existingAncestor(candidate string) (string, error) {
	for {
		if _, err := os.Stat(candidate); err == nil {
			return candidate, nil
		} else if !errors.Is(err, os.ErrNotExist) {
			return "", fmt.Errorf("inspect %s: %w", candidate, err)
		}
		parent := filepath.Dir(candidate)
		if parent == candidate {
			return "", errors.New("runtime data path has no existing filesystem ancestor")
		}
		candidate = parent
	}
}

func formatGiB(bytes uint64) string {
	return fmt.Sprintf("%.1f GiB", float64(bytes)/bytesPerGiB)
}
