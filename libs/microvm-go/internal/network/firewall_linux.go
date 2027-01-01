// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the license at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

//go:build linux

package network

import (
	"context"
	"errors"
	"fmt"
	"os/exec"
	"strings"
	"time"
)

const (
	iptablesCommand        = "iptables"
	firewalldCommand       = "firewall-cmd"
	firewalldTrusted       = "trusted"
	integrationComment     = "snapflow-sandboxes"
	vethWildcardSuffix     = "+"
	firstRulePosition      = "1"
	establishedStates      = "RELATED,ESTABLISHED"
	commandSuccessCheck    = "-C"
	commandInsert          = "-I"
	commandDelete          = "-D"
	commandListRules       = "-S"
	forwardChain           = "FORWARD"
	dockerUserChain        = "DOCKER-USER"
	xtablesLockWait        = "-w"
	firewallCommandTimeout = 30 * time.Second
)

type firewallIntegration struct {
	vethPrefix string
	transit    string
}

func (integration firewallIntegration) ensure(ctx context.Context) error {
	return errors.Join(integration.ensureIptables(ctx), integration.ensureFirewalld(ctx))
}

func (integration firewallIntegration) ensureIptables(ctx context.Context) error {
	if _, err := exec.LookPath(iptablesCommand); err != nil {
		return nil
	}
	chains := sandboxForwardingChains(ctx)
	var failures []error
	for _, rule := range integration.iptablesRules(chains) {
		if iptables(ctx, append([]string{commandSuccessCheck}, rule...)...) == nil {
			continue
		}
		insert := append([]string{commandInsert, rule[0], firstRulePosition}, rule[1:]...)
		if err := iptables(ctx, insert...); err != nil {
			failures = append(failures, fmt.Errorf("allow sandbox traffic through iptables %s: %w", rule[0], err))
		}
	}
	return errors.Join(failures...)
}

func (integration firewallIntegration) remove(ctx context.Context) error {
	return errors.Join(integration.removeIptables(ctx), integration.removeFirewalld(ctx))
}

func (integration firewallIntegration) removeIptables(ctx context.Context) error {
	if _, err := exec.LookPath(iptablesCommand); err != nil {
		return nil
	}
	var failures []error
	for _, rule := range integration.iptablesRules(sandboxForwardingChains(ctx)) {
		if iptables(ctx, append([]string{commandSuccessCheck}, rule...)...) != nil {
			continue
		}
		if err := iptables(ctx, append([]string{commandDelete}, rule...)...); err != nil {
			failures = append(failures, fmt.Errorf("remove the sandbox rule from iptables %s: %w", rule[0], err))
		}
	}
	return errors.Join(failures...)
}

func sandboxForwardingChains(ctx context.Context) []string {
	return forwardingChains(func(chain string) bool {
		return iptables(ctx, commandListRules, chain) == nil
	})
}

func forwardingChains(exists func(chain string) bool) []string {
	chains := []string{forwardChain}
	if exists(dockerUserChain) {
		chains = append(chains, dockerUserChain)
	}
	return chains
}

func (integration firewallIntegration) iptablesRules(chains []string) [][]string {
	interfaces := integration.vethPrefix + vethWildcardSuffix
	var rules [][]string
	for _, chain := range chains {
		rules = append(
			rules,
			[]string{chain, "-o", interfaces, "-m", "conntrack", "--ctstate", establishedStates, "-m", "comment", "--comment", integrationComment, "-j", "ACCEPT"},
			[]string{chain, "-i", interfaces, "-m", "comment", "--comment", integrationComment, "-j", "ACCEPT"},
		)
	}
	return rules
}

func (integration firewallIntegration) ensureFirewalld(ctx context.Context) error {
	if _, err := exec.LookPath(firewalldCommand); err != nil {
		return nil
	}
	if run(ctx, firewalldCommand, "--state") != nil {
		return nil
	}
	source := "--add-source=" + integration.transit
	zone := "--zone=" + firewalldTrusted
	if run(ctx, firewalldCommand, zone, "--query-source="+integration.transit) == nil {
		return nil
	}
	if err := run(ctx, firewalldCommand, zone, source); err != nil {
		return fmt.Errorf("trust sandbox transit range in firewalld: %w", err)
	}
	if err := run(ctx, firewalldCommand, "--permanent", zone, source); err != nil {
		return fmt.Errorf("persist sandbox transit range in firewalld: %w", err)
	}
	return nil
}

func (integration firewallIntegration) removeFirewalld(ctx context.Context) error {
	if _, err := exec.LookPath(firewalldCommand); err != nil {
		return nil
	}
	if run(ctx, firewalldCommand, "--state") != nil {
		return nil
	}
	zone := "--zone=" + firewalldTrusted
	var failures []error
	for _, scope := range [][]string{{zone}, {"--permanent", zone}} {
		if run(ctx, firewalldCommand, append(scope, "--query-source="+integration.transit)...) != nil {
			continue
		}
		if err := run(ctx, firewalldCommand, append(scope, "--remove-source="+integration.transit)...); err != nil {
			failures = append(failures, fmt.Errorf("stop trusting the sandbox transit range in firewalld: %w", err))
		}
	}
	return errors.Join(failures...)
}

func iptables(ctx context.Context, arguments ...string) error {
	return run(ctx, iptablesCommand, append([]string{xtablesLockWait}, arguments...)...)
}

func run(ctx context.Context, name string, arguments ...string) error {
	commandCtx, cancel := context.WithTimeout(ctx, firewallCommandTimeout)
	defer cancel()
	output, err := exec.CommandContext(commandCtx, name, arguments...).CombinedOutput()
	if err != nil {
		return fmt.Errorf("%w: %s", err, strings.TrimSpace(string(output)))
	}
	return nil
}
