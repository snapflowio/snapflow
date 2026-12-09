// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package certs

import (
	"crypto/tls"
	"crypto/x509"
	"errors"
	"fmt"
	"path/filepath"
	"sync/atomic"
	"time"
)

type Config struct {
	CertificateFile    string
	PrivateKeyFile     string
	OriginClientCAFile string
	TunnelClientCAFile string
}

type Reloader struct {
	config    Config
	current   atomic.Pointer[tls.Certificate]
	expiresAt atomic.Int64
}

func Open(config Config) (*Reloader, error) {
	if config.CertificateFile == "" || config.PrivateKeyFile == "" {
		return nil, errors.New(
			"TLS certificate and private-key files are required",
		)
	}
	reloader := &Reloader{config: config}
	if err := reloader.load(); err != nil {
		return nil, err
	}
	return reloader, nil
}

func (reloader *Reloader) TLSConfig() *tls.Config {
	return &tls.Config{
		GetCertificate: func(*tls.ClientHelloInfo) (*tls.Certificate, error) {
			certificate := reloader.current.Load()
			if certificate == nil {
				return nil, errors.New("edge TLS certificate is unavailable")
			}
			return certificate, nil
		},
	}
}

func (reloader *Reloader) ExpiresAt() time.Time {
	return time.Unix(reloader.expiresAt.Load(), 0)
}

func (reloader *Reloader) Store(certificate tls.Certificate) error {
	if len(certificate.Certificate) == 0 {
		return errors.New("edge TLS identity holds no certificate")
	}
	if certificate.Leaf == nil {
		leaf, err := x509.ParseCertificate(certificate.Certificate[0])
		if err != nil {
			return fmt.Errorf("parse edge TLS leaf certificate: %w", err)
		}
		certificate.Leaf = leaf
	}
	reloader.current.Store(&certificate)
	reloader.expiresAt.Store(certificate.Leaf.NotAfter.Unix())
	return nil
}

func (reloader *Reloader) load() error {
	certificate, err := tls.LoadX509KeyPair(
		reloader.config.CertificateFile,
		reloader.config.PrivateKeyFile,
	)
	if err != nil {
		return fmt.Errorf("load edge TLS identity: %w", err)
	}
	return reloader.Store(certificate)
}

const (
	stateTLSDirectory    = "tls"
	stateCertificateFile = "fullchain.pem"
	statePrivateKeyFile  = "private-key.pem"
	stateOriginClientCA  = "origin-client-ca.pem"
	stateTunnelClientCA  = "tunnel-client-ca.pem"
)

func StateConfig(stateDir string) Config {
	directory := filepath.Join(stateDir, stateTLSDirectory)
	return Config{
		CertificateFile:    filepath.Join(directory, stateCertificateFile),
		PrivateKeyFile:     filepath.Join(directory, statePrivateKeyFile),
		OriginClientCAFile: filepath.Join(directory, stateOriginClientCA),
		TunnelClientCAFile: filepath.Join(directory, stateTunnelClientCA),
	}
}
