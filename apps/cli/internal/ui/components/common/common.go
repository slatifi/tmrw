package common

import (
	"strings"

	"charm.land/lipgloss/v2"
)

type NavigateBackMsg struct{}

const logo = `
░██████████░███     ░███ ░█████████  ░██       ░██      ░██████  ░██         ░██████
    ░██    ░████   ░████ ░██     ░██ ░██       ░██     ░██   ░██ ░██           ░██  
    ░██    ░██░██ ░██░██ ░██     ░██ ░██  ░██  ░██    ░██        ░██           ░██  
    ░██    ░██ ░████ ░██ ░█████████  ░██ ░████ ░██    ░██        ░██           ░██  
    ░██    ░██  ░██  ░██ ░██   ░██   ░██░██ ░██░██    ░██        ░██           ░██  
    ░██    ░██       ░██ ░██    ░██  ░████   ░████     ░██   ░██ ░██           ░██  
    ░██    ░██       ░██ ░██     ░██ ░███     ░███      ░██████  ░██████████ ░██████
`

func RenderLogo() string {
	lines := strings.Split(logo, "\n")
	lineColors := lipgloss.Blend1D(len(lines), lipgloss.Color("#3FFFD2"), lipgloss.Color("#207DFF"))

	var b strings.Builder
	for i, line := range lines {
		b.WriteString(lipgloss.NewStyle().Foreground(lineColors[i]).Render(line))
		if i < len(lines)-1 {
			b.WriteString("\n")
		}
	}

	b.WriteString("\n\n")
	return b.String()
}

func LogoHeight() int {
	return lipgloss.Height(RenderLogo())
}

func WriteLogo(b *strings.Builder) {
	b.WriteString(RenderLogo())
}

func ContentSize(width int, height int, style lipgloss.Style, fixedHeights ...int) (int, int) {
	wf, hf := style.GetFrameSize()
	usedHeight := hf

	for _, fixedHeight := range fixedHeights {
		usedHeight += max(fixedHeight, 0)
	}

	return max(width-wf, 0), max(height-usedHeight, 0)
}
