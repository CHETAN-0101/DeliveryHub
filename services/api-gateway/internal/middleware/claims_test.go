package middleware

import (
	"encoding/json"
	"testing"
)

func TestKeycloakClaims(t *testing.T) {
	for _, audience := range []string{`"delivery-client"`, `["delivery-client","account"]`} {
		var claims JWTClaims
		payload := `{"sub":"customer1","aud":` + audience + `,"realm_access":{"roles":["customer"]}}`
		if err := json.Unmarshal([]byte(payload), &claims); err != nil {
			t.Fatal(err)
		}
		if claims.Subject != "customer1" || len(claims.Audience) == 0 || claims.Audience[0] != "delivery-client" ||
			len(claims.RealmAccess.Roles) != 1 || claims.RealmAccess.Roles[0] != "customer" {
			t.Fatalf("unexpected claims: %+v", claims)
		}
	}
}
