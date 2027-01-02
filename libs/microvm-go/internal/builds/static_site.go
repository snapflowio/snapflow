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

package builds

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"os"
	"path"
	"path/filepath"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/builds/sourcetree"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

const (
	staticSiteDirectory     = "/usr/share/nginx/html/"
	staticSiteConfiguration = "/etc/nginx/conf.d/default.conf"
	staticSiteIgnore        = ".git\n.env\n.env.*\n.dockerignore\nDockerfile\ndocker-compose.y*ml\n"
	dockerfileIgnoreSuffix  = ".dockerignore"
	staticConfigurationMark = "SNAPFLOW_NGINX"
)

//go:embed nginx/static.conf
var staticConfiguration string

//go:embed nginx/single-page.conf
var singlePageConfiguration string

func (run buildRun) planStatic() (solvePlan, error) {
	definition := run.job.request.Definition
	directory, err := run.buildDirectory()
	if err != nil {
		return solvePlan{}, err
	}
	published, err := run.tree().Relative(definition.PublishDirectory)
	if err != nil {
		return solvePlan{}, err
	}
	if _, err := (sourcetree.Tree{Root: directory}).Directory(published); err != nil {
		return solvePlan{}, err
	}
	stage, err := staticSiteStage("", published, definition.SinglePageApp)
	if err != nil {
		return solvePlan{}, err
	}
	plan := newSolvePlan(dockerfileFrontend, definition)
	plan.context = directory
	plan.dockerfile, err = run.writeDefinition(stage, staticSiteIgnore)
	return plan, err
}

func staticSiteStage(from, published string, singlePage bool) (string, error) {
	configuration := staticConfiguration
	if singlePage {
		configuration = singlePageConfiguration
	}
	copied, err := json.Marshal([]string{strings.TrimSuffix(published, "/") + "/", staticSiteDirectory})
	if err != nil {
		return "", fmt.Errorf("encode the published directory: %w", err)
	}
	if from != "" {
		from = "--from=" + from + " "
	}
	return fmt.Sprintf("FROM %s\nRUN rm -rf %s*\nCOPY <<'%s' %s\n%s%s\nCOPY --chmod=a+rX %s%s\n",
		microvm.BuildStaticServerImage, staticSiteDirectory,
		staticConfigurationMark, staticSiteConfiguration, configuration, staticConfigurationMark,
		from, copied), nil
}

func (run buildRun) writeDefinition(dockerfile, ignore string) (string, error) {
	directory := run.job.workspace.definition
	if err := os.MkdirAll(directory, fileio.PrivateDirectory); err != nil {
		return "", fmt.Errorf("create the build definition directory: %w", err)
	}
	files := map[string]string{sourcetree.DockerfileName: dockerfile}
	if ignore != "" {
		files[sourcetree.DockerfileName+dockerfileIgnoreSuffix] = ignore
	}
	for name, content := range files {
		if err := os.WriteFile(filepath.Join(directory, name), []byte(content), fileio.SharedFile); err != nil {
			return "", fmt.Errorf("write the build definition %s: %w", path.Base(name), err)
		}
	}
	return directory, nil
}
