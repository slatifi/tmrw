package config

import (
	"fmt"
	"io"
	"os"
	"strings"
)

const CONFIG_FILE_NAME = "config"

func getConfigPath() (string, error) {
	homeDir, err := os.UserHomeDir()
	if err != nil {
		return "", fmt.Errorf("failed to get user config directory: %v", err)
	}
	return fmt.Sprintf("%s/.config/tmrw/%s", homeDir, CONFIG_FILE_NAME), nil
}

func ConfigExists() bool {
	path, err := getConfigPath()

	if err != nil {
		return false
	}

	_, err = os.Stat(path)
	return err == nil
}

func parseConfig(data []byte) (*Config, error) {
	lines := strings.Split(string(data), "\n")

	config := &Config{}
	for _, line := range lines {
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}

		parts := strings.SplitN(line, "=", 2)
		if len(parts) != 2 {
			return nil, fmt.Errorf("invalid config line: %s", line)
		}

		key := strings.ToLower(strings.TrimSpace(parts[0]))
		value := strings.TrimSpace(parts[1])

		switch key {
		case "url":
			config.url = value
		case "username":
			config.username = value
		case "password":
			config.password = value
		default:
			return nil, fmt.Errorf("unknown config key: %s", key)
		}
	}

	if err := config.Validate(); err != nil {
		return nil, err
	}

	return config, nil
}

func newConfigFromFile(path string) (*Config, error) {
	file, err := os.Open(path)
	if err != nil {
		return nil, fmt.Errorf("failed to open config file: %w", err)
	}

	defer file.Close()

	data, err := io.ReadAll(file)
	if err != nil {
		return nil, fmt.Errorf("failed to read config file: %w", err)
	}

	return parseConfig(data)
}

func LoadConfig() (*Config, error) {
	path, err := getConfigPath()
	if err != nil {
		return nil, fmt.Errorf("failed to get config path: %w", err)
	}
	return newConfigFromFile(path)
}

func (c *Config) Store() error {
	if err := c.Validate(); err != nil {
		return fmt.Errorf("config validation failed: %w", err)
	}

	path, err := getConfigPath()
	if err != nil {
		return fmt.Errorf("failed to get config path: %w", err)
	}

	parentDir := path[:len(path)-len(CONFIG_FILE_NAME)-1]
	if err := os.MkdirAll(parentDir, 0700); err != nil {
		return fmt.Errorf("failed to create config directory: %w", err)
	}

	file, err := os.OpenFile(path, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0600)

	if err != nil {
		return fmt.Errorf("failed to create config file: %w", err)
	}

	defer file.Close()

	_, err = fmt.Fprintf(file, "url=%s\nusername=%s\npassword=%s\n", c.url, c.username, c.password)
	if err != nil {
		return fmt.Errorf("failed to write config file: %w", err)
	}
	return nil
}
