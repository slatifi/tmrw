package config

import (
	"fmt"
	"net/url"
	"strings"

	"github.com/slatifi/tmrw/apps/cli/internal/camunda"
)

type Config struct {
	url      string
	username string
	password string
}

func New(url, username, password string) *Config {
	return &Config{
		url:      url,
		username: username,
		password: password,
	}
}

func (c *Config) Complete() bool {
	return c.url != "" && c.username != "" && c.password != ""
}

func (c *Config) String() string {
	return fmt.Sprintf("%s:%s@%s", c.username, strings.Repeat("*", len(c.password)), c.url)
}

func (c *Config) Validate() error {
	if !c.Complete() {
		return fmt.Errorf("config is incomplete")
	}

	parsedUrl, err := url.ParseRequestURI(c.url)
	if err != nil {
		return fmt.Errorf("invalid URL: %w", err)
	}
	urlStr := parsedUrl.Scheme + "://" + parsedUrl.Host

	client, err := camunda.NewClient(urlStr, c.username, c.password)

	if err != nil {
		return fmt.Errorf("failed to create camunda client: %w", err)
	}

	if err := client.CheckStatus(); err != nil {
		return fmt.Errorf("failed to connect to camunda cluster: %w", err)
	}

	if err := client.CheckAuth(); err != nil {
		return fmt.Errorf("failed to authenticate with camunda cluster: %w", err)
	}

	return nil
}

func (c *Config) NewCamundaClient() (*camunda.Client, error) {
	return camunda.NewClient(c.url, c.username, c.password)
}
