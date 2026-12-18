package main

import _ "embed"

//go:embed build/appicon.png
var appIcon []byte

const (
	startupWidth  = 1080
	startupHeight = 680
	minimumWidth  = 850
	minimumHeight = 540
	startupMargin = 20
)

func compactStartupSize(workWidth, workHeight int) (width, height int) {
	fit := func(available, preferred int) int {
		if available <= 0 {
			return preferred
		}
		// Leave edges visible, even on displays where scaling leaves few DIPs.
		margin := min(startupMargin, available/10)
		return min(preferred, available-2*margin)
	}
	return fit(workWidth, startupWidth), fit(workHeight, startupHeight)
}
