// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package main

import (
	"errors"
	"fmt"
	"io/fs"
	"os"

	"github.com/snapflowio/common-go/pkg/guestspec"
	"github.com/snapflowio/microvm-go/guest"
)

type config struct {
	ComputerUsePluginPath string
}

func loadConfig() (config, error) {
	desktop, err := desktopEnabled(guest.ServiceCredentialPath(guestspec.DesktopService))
	if err != nil {
		return config{}, err
	}
	var cfg config
	if desktop {
		cfg.ComputerUsePluginPath = guestspec.ComputerUsePluginPath
	}
	return cfg, nil
}

func desktopEnabled(credentialFile string) (bool, error) {
	info, err := os.Stat(credentialFile)
	if errors.Is(err, fs.ErrNotExist) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("detect the desktop capability: %w", err)
	}
	if !info.Mode().IsRegular() {
		return false, fmt.Errorf("desktop credential %s is not a regular file", credentialFile)
	}
	return true, nil
}
