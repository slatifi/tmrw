package common

import "charm.land/lipgloss/v2"

var (
	ScreenStyle = lipgloss.NewStyle().Margin(1, 2)

	FocusedFieldStyle = lipgloss.NewStyle().Foreground(lipgloss.Color("205"))
	BlurredFieldStyle = lipgloss.NewStyle().Foreground(lipgloss.Color("240"))

	TitleStyle   = lipgloss.NewStyle().Background(lipgloss.Color("62")).Foreground(lipgloss.Color("230")).Padding(0, 1)
	ErrorStyle   = lipgloss.NewStyle().Foreground(lipgloss.Color("160")).Bold(true)
	SuccessStyle = lipgloss.NewStyle().Foreground(lipgloss.Color("34")).Bold(true)
	HelpStyle    = lipgloss.NewStyle().Foreground(lipgloss.Color("240")).Italic(true)
)
