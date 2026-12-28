// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

//go:build linux

package notices

import (
	"encoding/json"
	"fmt"
	"os"
	"slices"
	"strings"
	"unicode"
)

const (
	documentElement          = "SPDXRef-DOCUMENT"
	describesRelation        = "DESCRIBES"
	packageURLReference      = "purl"
	goModuleURLPrefix        = "pkg:golang/"
	goStandardLibrary        = "stdlib"
	goStandardLibraryHeading = "## Go standard library"
)

type spdxDocument struct {
	Describes     []string           `json:"documentDescribes"`
	Packages      []spdxPackage      `json:"packages"`
	Relationships []spdxRelationship `json:"relationships"`
}

type spdxPackage struct {
	ID         string          `json:"SPDXID"`
	Name       string          `json:"name"`
	Version    string          `json:"versionInfo"`
	Concluded  string          `json:"licenseConcluded"`
	Declared   string          `json:"licenseDeclared"`
	References []spdxReference `json:"externalRefs"`
}

type spdxReference struct {
	Type    string `json:"referenceType"`
	Locator string `json:"referenceLocator"`
}

type spdxRelationship struct {
	Element string `json:"spdxElementId"`
	Type    string `json:"relationshipType"`
	Related string `json:"relatedSpdxElement"`
}

func licenseOperators() []string {
	return []string{"AND", "OR", "WITH", "NOASSERTION", "NONE"}
}

func copyleftPrefixes() []string {
	return []string{"GPL-", "AGPL-"}
}

func copyleftComponents() []string {
	return []string{"linux-kernel", "e2fsprogs", "git", "busybox", "erofs-utils"}
}

func readSBOM(path string) (spdxDocument, error) {
	contents, err := os.ReadFile(path)
	if err != nil {
		return spdxDocument{}, fmt.Errorf("read SBOM %s: %w", path, err)
	}
	var document spdxDocument
	if err := json.Unmarshal(contents, &document); err != nil {
		return spdxDocument{}, fmt.Errorf("decode SBOM %s: %w", path, err)
	}
	return document, nil
}

func (document spdxDocument) shippedPackages() []spdxPackage {
	roots := slices.Clone(document.Describes)
	for _, relationship := range document.Relationships {
		if relationship.Element == documentElement && relationship.Type == describesRelation {
			roots = append(roots, relationship.Related)
		}
	}
	return slices.DeleteFunc(slices.Clone(document.Packages), func(shipped spdxPackage) bool {
		return slices.Contains(roots, shipped.ID) || strings.HasPrefix(shipped.Name, firstPartyPrefix)
	})
}

func (shipped spdxPackage) listedIn(notices string) bool {
	switch {
	case shipped.Name == goStandardLibrary:
		return strings.Contains(notices, goStandardLibraryHeading)
	case shipped.goModule():
		return strings.Contains(notices, moduleHeading(shipped.Name, shipped.Version))
	default:
		return strings.Contains(strings.ToLower(notices), strings.ToLower(shipped.Name))
	}
}

func (shipped spdxPackage) goModule() bool {
	return slices.ContainsFunc(shipped.References, func(reference spdxReference) bool {
		return reference.Type == packageURLReference && strings.HasPrefix(reference.Locator, goModuleURLPrefix)
	})
}

func (shipped spdxPackage) licenses() []string {
	var identifiers []string
	for _, expression := range []string{shipped.Concluded, shipped.Declared} {
		for _, field := range strings.FieldsFunc(expression, isExpressionSeparator) {
			if !slices.Contains(licenseOperators(), strings.ToUpper(field)) {
				identifiers = append(identifiers, field)
			}
		}
	}
	slices.Sort(identifiers)
	return slices.Compact(identifiers)
}

func (shipped spdxPackage) copyleftAllowed() bool {
	return slices.Contains(copyleftComponents(), strings.ToLower(shipped.Name))
}

func isExpressionSeparator(character rune) bool {
	return unicode.IsSpace(character) || character == '(' || character == ')'
}

func isCopyleft(identifier string) bool {
	return slices.ContainsFunc(copyleftPrefixes(), func(prefix string) bool {
		return strings.HasPrefix(strings.ToUpper(identifier), prefix)
	})
}
