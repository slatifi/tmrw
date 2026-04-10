package common

import (
	"strings"

	tea "charm.land/bubbletea/v2"
	"charm.land/lipgloss/v2"
)

type ShellOptions struct {
	Style          lipgloss.Style
	ViewportWidth  int
	ViewportHeight int
	Body           string
	Footer         string
}

func DefaultShellOptions() ShellOptions {
	return ShellOptions{Style: ScreenStyle}
}

func RenderShell(options ShellOptions) tea.View {
	style := options.Style

	var top strings.Builder
	top.WriteString(RenderLogo())

	if options.Body != "" {
		top.WriteString(options.Body)
	}

	footer := options.Footer
	spacer := 0
	if footer != "" && options.ViewportHeight > 0 {
		_, contentHeight := ContentSize(options.ViewportWidth, options.ViewportHeight, style)
		spacer = max(contentHeight-lipgloss.Height(top.String())-lipgloss.Height(footer), 0)
	}

	var b strings.Builder
	b.WriteString(top.String())
	if footer != "" {
		if !strings.HasSuffix(top.String(), "\n") {
			b.WriteString("\n")
		}
		b.WriteString(strings.Repeat("\n", max(spacer-1, 0)))
		b.WriteString(footer)
	}

	return tea.NewView(style.Render(b.String()))
}

func ShellBodySize(width int, height int, style lipgloss.Style, footer string) (int, int) {
	fixedHeights := []int{LogoHeight()}

	if footer != "" {
		fixedHeights = append(fixedHeights, lipgloss.Height(footer))
	}

	return ContentSize(width, height, style, fixedHeights...)
}
