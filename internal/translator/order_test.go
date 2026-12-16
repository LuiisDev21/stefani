package translator

import (
	"net/http"
	"reflect"
	"testing"
)

func TestProviderOrderKeepsRequestedOrderAndAppendsTheRest(t *testing.T) {
	got := providerOrder([]string{"chrome", "unknown", "unison", "chrome"})
	want := []string{"chrome", "unison", "google"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("providerOrder = %v, want %v", got, want)
	}
}

func TestProviderOrderDefaultCascade(t *testing.T) {
	got := providerOrder(nil)
	want := []string{"unison", "google", "chrome"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("providerOrder(nil) = %v, want %v", got, want)
	}
}

func TestGoogleEndpointLookup(t *testing.T) {
	client := New(http.DefaultClient).WithEndpoints("https://unison.test", "https://gtx.test", "https://chrome.test")
	if endpoint, ok := client.googleEndpoint("google"); !ok || endpoint.url != "https://gtx.test" {
		t.Fatalf("google endpoint = %+v ok=%v", endpoint, ok)
	}
	if endpoint, ok := client.googleEndpoint("chrome"); !ok || endpoint.url != "https://chrome.test" {
		t.Fatalf("chrome endpoint = %+v ok=%v", endpoint, ok)
	}
}
