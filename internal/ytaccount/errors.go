package ytaccount

import "errors"

// ErrUnsupported means this platform cannot read the WebView profile at all. It
// is a normal state, not a failure: callers report "not connected" instead of
// surfacing an error.
var ErrUnsupported = errors.New("la cuenta de YouTube Music solo está disponible en Windows")
