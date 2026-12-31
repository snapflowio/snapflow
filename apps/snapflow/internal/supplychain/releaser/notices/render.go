// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

//go:build linux

package notices

import (
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
)

const (
	apacheReference = "License: Apache-2.0 (see [Apache License 2.0](#apache-license-20)).\n\n"
	textBlockOpen   = "```text\n"
	textBlockClose  = "\n```\n\n"
	headingFormat   = "### %s %s\n\n"
	apacheTitle     = "Apache License"
	apacheVersion   = "Version 2.0"
	gplTitle        = "GNU GENERAL PUBLIC LICENSE"
	gplTwoVersion   = "Version 2, June 1991"
)

func renderModules(modules []Module) (string, error) {
	var rendered strings.Builder
	for _, module := range modules {
		section, err := renderModule(module)
		if err != nil {
			return "", err
		}
		rendered.WriteString(section)
	}
	return rendered.String(), nil
}

func renderModule(module Module) (string, error) {
	if module.Dir == "" {
		return "", fmt.Errorf("module %s@%s has no local directory; run go mod download", module.Path, module.Version)
	}
	license, err := readModuleFile(module, "license", "licence", "copying")
	if err != nil {
		return "", err
	}
	if license == "" {
		return "", fmt.Errorf("module %s@%s has no license file", module.Path, module.Version)
	}
	if strings.Contains(license, gplTitle) && strings.Contains(license, gplTwoVersion) {
		return "", fmt.Errorf("module %s@%s is GPL-2.0, which cannot be linked into an AGPL-3.0 program", module.Path, module.Version)
	}
	heading := fmt.Sprintf(headingFormat, module.Path, module.Version)
	if !strings.Contains(license, apacheTitle) || !strings.Contains(license, apacheVersion) {
		return heading + textBlock(license), nil
	}
	notice, err := readModuleFile(module, "notice")
	if err != nil {
		return "", err
	}
	if notice == "" {
		return heading + apacheReference, nil
	}
	return heading + apacheReference + textBlock(notice), nil
}

func readModuleFile(module Module, prefixes ...string) (string, error) {
	entries, err := os.ReadDir(module.Dir)
	if err != nil {
		return "", fmt.Errorf("read module %s@%s: %w", module.Path, module.Version, err)
	}
	index := slices.IndexFunc(entries, func(entry os.DirEntry) bool {
		return entry.Type().IsRegular() && slices.ContainsFunc(prefixes, func(prefix string) bool {
			return strings.HasPrefix(strings.ToLower(entry.Name()), prefix)
		})
	})
	if index < 0 {
		return "", nil
	}
	contents, err := os.ReadFile(filepath.Join(module.Dir, entries[index].Name()))
	if err != nil {
		return "", fmt.Errorf("read module %s@%s: %w", module.Path, module.Version, err)
	}
	return string(contents), nil
}

func textBlock(contents string) string {
	return textBlockOpen + strings.TrimRight(contents, "\n") + textBlockClose
}
