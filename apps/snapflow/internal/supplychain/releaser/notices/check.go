// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

//go:build linux

package notices

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

type CheckConfig struct {
	Notices string
	SBOMs   []string
}

func Check(cfg CheckConfig) error {
	contents, err := os.ReadFile(cfg.Notices)
	if err != nil {
		return fmt.Errorf("read third-party notices: %w", err)
	}
	notices := string(contents)
	var problems []error
	for _, path := range cfg.SBOMs {
		document, err := readSBOM(path)
		if err != nil {
			return err
		}
		for _, shipped := range document.shippedPackages() {
			problems = append(problems, packageProblems(filepath.Base(path), notices, shipped)...)
		}
	}
	return errors.Join(problems...)
}

func packageProblems(sbom, notices string, shipped spdxPackage) []error {
	var problems []error
	if !shipped.listedIn(notices) {
		problems = append(problems, fmt.Errorf("%s: %s %s is not in the third-party notices", sbom, shipped.Name, shipped.Version))
	}
	for _, license := range shipped.licenses() {
		if !strings.Contains(notices, license) {
			problems = append(problems, fmt.Errorf("%s: the %s licence of %s %s is not in the third-party notices", sbom, license, shipped.Name, shipped.Version))
		}
		if isCopyleft(license) && !shipped.copyleftAllowed() {
			problems = append(problems, fmt.Errorf("%s: %s %s is %s, which is not an allowed copyleft component", sbom, shipped.Name, shipped.Version, license))
		}
	}
	return problems
}
