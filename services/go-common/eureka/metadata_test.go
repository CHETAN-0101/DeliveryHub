package eureka

import (
	"encoding/xml"
	"strings"
	"testing"
)

func TestRegistrationXML(t *testing.T) {
	cfg := DefaultClientConfig("driver-service")
	cfg.Metadata["grpc-port"] = "9096"
	body, err := NewClient(cfg).buildInstanceXML()
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(body, "<instance>") || !strings.Contains(body, "<grpc-port>9096</grpc-port>") {
		t.Fatal(body)
	}
	var instance Instance
	if err := xml.Unmarshal([]byte(body), &instance); err != nil {
		t.Fatal(err)
	}
	if instance.Metadata["grpc-port"] != "9096" {
		t.Fatal(instance.Metadata)
	}
}
