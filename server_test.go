package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"testing"
)

const sampleCart = "{\"items\":[{\"id\":\"instagram-creator\",\"quantity\":1},{\"id\":\"tiktok-creator\",\"quantity\":1}],\"promoCode\":\"social10\"}"

func TestGoQuoteAndInvoiceAgree(t *testing.T) {
	handler, err := newShop(os.DirFS("."))
	if err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest(http.MethodPost, "/api/cart/quote", strings.NewReader(sampleCart))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("quote HTTP %d: %s", response.Code, response.Body)
	}

	var receipt bill
	if err := json.Unmarshal(response.Body.Bytes(), &receipt); err != nil {
		t.Fatal(err)
	}
	if receipt.Subtotal != 3975 || receipt.Discount != 398 || receipt.Total != 3577 || receipt.Lines[0].UnitPrice != 2175 {
		t.Fatalf("unexpected receipt: %+v", receipt)
	}

	form := url.Values{"cart": {sampleCart}}
	request = httptest.NewRequest(http.MethodPost, "/api/cart/invoice", strings.NewReader(form.Encode()))
	request.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK || !strings.Contains(response.Body.String(), "Счёт по корзине") ||
		!strings.Contains(response.Body.String(), formatRubles(receipt.Total)) {
		t.Fatalf("unexpected invoice HTTP %d: %s", response.Code, response.Body)
	}
}

func TestGoRejectsInvalidCart(t *testing.T) {
	handler, err := newShop(os.DirFS("."))
	if err != nil {
		t.Fatal(err)
	}
	for name, payload := range map[string]string{
		"unknown":      "{\"items\":[{\"id\":\"missing-item\",\"quantity\":1}]}",
		"unavailable":  "{\"items\":[{\"id\":\"snapchat-profile\",\"quantity\":1}]}",
		"over limit":   "{\"items\":[{\"id\":\"facebook-page\",\"quantity\":100}]}",
		"duplicate":    "{\"items\":[{\"id\":\"facebook-page\",\"quantity\":1},{\"id\":\"facebook-page\",\"quantity\":1}]}",
		"client price": "{\"items\":[{\"id\":\"facebook-page\",\"quantity\":1,\"price\":1}]}",
	} {
		t.Run(name, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodPost, "/api/cart/quote", strings.NewReader(payload))
			request.Header.Set("Content-Type", "application/json")
			response := httptest.NewRecorder()
			handler.ServeHTTP(response, request)
			if response.Code != http.StatusBadRequest {
				t.Fatalf("HTTP %d: %s", response.Code, response.Body)
			}
		})
	}
}

func TestStaticRoutesExposeOnlySiteFiles(t *testing.T) {
	handler, err := newShop(os.DirFS("."))
	if err != nil {
		t.Fatal(err)
	}
	for _, sitePath := range []string{"/server.go", "/.git/config", "/templates/invoice.html", "/images/"} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, sitePath, nil))
		if response.Code != http.StatusNotFound {
			t.Errorf("%s: HTTP %d", sitePath, response.Code)
		}
	}
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/cart.html", nil))
	if response.Code != http.StatusOK || !strings.Contains(response.Body.String(), "socialmarket-cart-api") {
		t.Fatalf("cart page missing Go integration: HTTP %d", response.Code)
	}
}
