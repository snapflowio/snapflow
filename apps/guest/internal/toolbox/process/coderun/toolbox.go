// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package coderun

import (
	_ "embed"
	"encoding/base64"
	"fmt"
	"regexp"
	"strings"

	"github.com/snapflowio/guest/internal/shell"
)

//go:embed matplotlib_wrapper.py
var matplotlibWrapper string

const (
	languagePython          = "python"
	languageJavaScript      = "javascript"
	languageTypeScript      = "typescript"
	nodeRequirePrelude      = `globalThis.require ??= process.getBuiltinModule("module").createRequire(process.cwd() + "/");`
	encodedCodePlaceholder  = "{encoded_code}"
	matplotlibImportPattern = `(?m)^[^#]*(?:import\s+matplotlib|from\s+matplotlib|__import__\s*\(\s*['"]matplotlib['"]|importlib\.import_module\s*\(\s*['"]matplotlib['"]|loader\.load_module\s*\(\s*['"]matplotlib['"]|sys\.modules\[['"]matplotlib['"]\])`
)

var matplotlibImport = regexp.MustCompile(matplotlibImportPattern)

func runCommand(language, code string, argv []string) (string, error) {
	switch language {
	case languagePython:
		return pythonRunCommand(code, argv), nil
	case languageJavaScript:
		return javascriptRunCommand(code, argv), nil
	case languageTypeScript:
		return typescriptRunCommand(code, argv), nil
	default:
		return "", fmt.Errorf("unsupported language: %s", language)
	}
}

func pythonRunCommand(code string, argv []string) string {
	encodedCode := base64.StdEncoding.EncodeToString([]byte(code))
	if matplotlibImport.MatchString(code) {
		wrappedCode := strings.Replace(matplotlibWrapper, encodedCodePlaceholder, encodedCode, 1)
		encodedCode = base64.StdEncoding.EncodeToString([]byte(wrappedCode))
	}
	return fmt.Sprintf("printf '%%s' '%s' | base64 -d | python3 -u - %s", encodedCode, shell.QuoteJoin(argv))
}

func javascriptRunCommand(code string, argv []string) string {
	encodedCode := base64.StdEncoding.EncodeToString([]byte(code))
	return fmt.Sprintf("printf '%%s' '%s' | base64 -d | node - %s", encodedCode, shell.QuoteJoin(argv))
}

func typescriptRunCommand(code string, argv []string) string {
	encodedCode := base64.StdEncoding.EncodeToString([]byte(nodeRequirePrelude + code))
	parts := []string{
		`_f="$PWD"`,
		`[ -w "$_f" ] || _f=/tmp`,
		`_f="$_f/.snapflow-$$.mts"`,
		`_run=tsx`,
		`command -v tsx >/dev/null 2>&1 || _run="npx --yes --loglevel=error tsx"`,
		fmt.Sprintf(`printf '%%s' '%s' | base64 -d > "$_f"`, encodedCode),
		fmt.Sprintf(`npm_config_loglevel=error $_run "$_f" %s`, shell.QuoteJoin(argv)),
		`_code=$?`,
		`rm -f "$_f"`,
		`exit $_code`,
	}
	return strings.Join(parts, "; ")
}
