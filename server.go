package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"html/template"
	"io"
	"io/fs"
	"log"
	"mime"
	"net/http"
	"os"
	"path"
	"regexp"
	"strings"
	"time"
)

const (
	maxCartSize = 8192
	maxQuantity = 99
	promoCode   = "SOCIAL10"
	promoRate   = 10
)

type product struct {
	ID              string
	Title           string
	Price           int64
	DiscountPercent int64
	IsAvailable     bool
}

type cartItem struct {
	ID       string `json:"id"`
	Quantity int64  `json:"quantity"`
}

type cartRequest struct {
	Items     []cartItem `json:"items"`
	PromoCode string     `json:"promoCode"`
}

type billLine struct {
	ID        string `json:"id"`
	Title     string `json:"title"`
	Quantity  int64  `json:"quantity"`
	UnitPrice int64  `json:"unitPrice"`
	Total     int64  `json:"total"`
}

type bill struct {
	Lines     []billLine `json:"lines"`
	PromoCode string     `json:"promoCode"`
	Subtotal  int64      `json:"subtotal"`
	Discount  int64      `json:"discount"`
	Total     int64      `json:"total"`
}

func main() {
	address := flag.String("addr", "127.0.0.1:8080", "адрес HTTP-сервера")
	flag.Parse()

	root, err := os.OpenRoot(".")
	if err != nil {
		log.Fatal(err)
	}
	defer root.Close()

	handler, err := newShop(root.FS())
	if err != nil {
		log.Fatal(err)
	}
	server := &http.Server{
		Addr:              *address,
		Handler:           handler,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       30 * time.Second,
	}
	log.Printf("SocialMarket: http://%s", *address)
	log.Fatal(server.ListenAndServe())
}

func newShop(site fs.FS) (http.Handler, error) {
	data, err := fs.ReadFile(site, "js/data.js")
	if err != nil {
		return nil, fmt.Errorf("чтение каталога: %w", err)
	}
	catalog, err := parseCatalog(string(data))
	if err != nil {
		return nil, err
	}
	invoicePage, err := template.New("invoice.html").Funcs(template.FuncMap{"rubles": formatRubles}).ParseFS(site, "templates/invoice.html")
	if err != nil {
		return nil, fmt.Errorf("чтение шаблона счёта: %w", err)
	}

	s := &shopServer{site: site, catalog: catalog, invoicePage: invoicePage}
	mux := http.NewServeMux()
	mux.HandleFunc("/api/cart/quote", s.quote)
	mux.HandleFunc("/api/cart/invoice", s.invoice)
	mux.HandleFunc("/", s.static)
	return mux, nil
}

func parseCatalog(source string) (map[string]product, error) {
	_, remainder, foundStart := strings.Cut(source, "/* BEGIN PRODUCT JSON */")
	data, _, foundEnd := strings.Cut(remainder, "/* END PRODUCT JSON */")
	if !foundStart || !foundEnd {
		return nil, errors.New("в js/data.js отсутствует блок PRODUCT JSON")
	}
	var products []product
	if err := json.Unmarshal([]byte(data), &products); err != nil {
		return nil, fmt.Errorf("неверный блок PRODUCT JSON: %w", err)
	}
	if len(products) == 0 || len(products) > 100 {
		return nil, errors.New("каталог должен содержать от 1 до 100 карточек")
	}
	catalog := make(map[string]product, len(products))
	for _, item := range products {
		if item.ID == "" || item.Title == "" || item.Price < 1 || item.Price > 1_000_000_000 ||
			item.DiscountPercent < 0 || item.DiscountPercent > 100 {
			return nil, fmt.Errorf("неверные данные товара %q", item.ID)
		}
		if _, repeated := catalog[item.ID]; repeated {
			return nil, fmt.Errorf("повторяющийся товар %q", item.ID)
		}
		catalog[item.ID] = item
	}
	return catalog, nil
}

func calculateBill(catalog map[string]product, request cartRequest) (bill, error) {
	if len(request.Items) == 0 || len(request.Items) > len(catalog) {
		return bill{}, errors.New("проверьте состав корзины")
	}
	code := strings.ToUpper(strings.TrimSpace(request.PromoCode))
	if code != "" && code != promoCode {
		return bill{}, errors.New("промокод не найден")
	}

	receipt := bill{PromoCode: code, Lines: make([]billLine, 0, len(request.Items))}
	seen := make(map[string]bool, len(request.Items))
	for _, item := range request.Items {
		product, known := catalog[item.ID]
		if !known || !product.IsAvailable {
			return bill{}, errors.New("одна из позиций недоступна")
		}
		if seen[item.ID] {
			return bill{}, errors.New("позиции в корзине не должны повторяться")
		}
		if item.Quantity < 1 || item.Quantity > maxQuantity {
			return bill{}, fmt.Errorf("количество должно быть от 1 до %d", maxQuantity)
		}
		seen[item.ID] = true
		unitPrice := product.Price - roundedPercent(product.Price, product.DiscountPercent)
		lineTotal := unitPrice * item.Quantity
		receipt.Lines = append(receipt.Lines, billLine{
			ID:        product.ID,
			Title:     product.Title,
			Quantity:  item.Quantity,
			UnitPrice: unitPrice,
			Total:     lineTotal,
		})
		receipt.Subtotal += lineTotal
	}

	if code == promoCode {
		receipt.Discount = roundedPercent(receipt.Subtotal, promoRate)
	}
	receipt.Total = receipt.Subtotal - receipt.Discount
	return receipt, nil
}

func roundedPercent(value, percent int64) int64 {
	return (value*percent + 50) / 100
}

type shopServer struct {
	site        fs.FS
	catalog     map[string]product
	invoicePage *template.Template
}

func (s *shopServer) quote(w http.ResponseWriter, r *http.Request) {
	if !allowMethods(w, r, http.MethodPost) {
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	contentType, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if contentType != "application/json" {
		writeJSON(w, http.StatusUnsupportedMediaType, map[string]string{"error": "передайте корзину в формате JSON"})
		return
	}

	request, err := decodeCart(http.MaxBytesReader(w, r.Body, maxCartSize))
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	receipt, err := calculateBill(s.catalog, request)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, receipt)
}

func (s *shopServer) invoice(w http.ResponseWriter, r *http.Request) {
	if !allowMethods(w, r, http.MethodPost) {
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("X-Robots-Tag", "noindex")
	w.Header().Set("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'")
	r.Body = http.MaxBytesReader(w, r.Body, maxCartSize)
	if err := r.ParseForm(); err != nil {
		http.Error(w, "Не удалось прочитать корзину.", http.StatusBadRequest)
		return
	}
	request, err := decodeCart(strings.NewReader(r.PostForm.Get("cart")))
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	receipt, err := calculateBill(s.catalog, request)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	var output bytes.Buffer
	if err := s.invoicePage.Execute(&output, receipt); err != nil {
		log.Printf("Шаблон счёта: %v", err)
		http.Error(w, "Не удалось подготовить счёт.", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_, _ = w.Write(output.Bytes())
}

func decodeCart(input io.Reader) (cartRequest, error) {
	var request cartRequest
	decoder := json.NewDecoder(input)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&request); err != nil {
		return request, errors.New("не удалось прочитать корзину")
	}
	var extra json.RawMessage
	if err := decoder.Decode(&extra); err != io.EOF {
		return request, errors.New("передайте ровно одну корзину")
	}
	return request, nil
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func allowMethods(w http.ResponseWriter, r *http.Request, methods ...string) bool {
	for _, method := range methods {
		if r.Method == method {
			return true
		}
	}
	w.Header().Set("Allow", strings.Join(methods, ", "))
	http.Error(w, "Метод не поддерживается.", http.StatusMethodNotAllowed)
	return false
}

var staticPages = map[string]bool{
	"index.html": true, "catalog.html": true, "category.html": true, "product.html": true,
	"cart.html": true, "order.html": true, "contacts.html": true, "account.html": true,
	"robots.txt": true, "sitemap.xml": true,
}

var assetName = regexp.MustCompile("^[A-Za-z0-9][A-Za-z0-9._-]*$")

var staticTypes = map[string]string{
	".html": "text/html; charset=utf-8",
	".css":  "text/css; charset=utf-8",
	".js":   "text/javascript; charset=utf-8",
	".txt":  "text/plain; charset=utf-8",
	".xml":  "application/xml; charset=utf-8",
	".svg":  "image/svg+xml",
	".png":  "image/png",
	".webp": "image/webp",
}

func staticPath(urlPath string) (string, bool) {
	name := strings.TrimPrefix(urlPath, "/")
	if name == "" {
		return "index.html", true
	}
	if staticPages[name] {
		return name, true
	}
	folder, filename, ok := strings.Cut(name, "/")
	if !ok || !assetName.MatchString(filename) {
		return "", false
	}
	switch path.Ext(filename) {
	case ".css":
		return name, folder == "css"
	case ".js":
		return name, folder == "js"
	case ".svg", ".png", ".webp":
		return name, folder == "images"
	default:
		return "", false
	}
}

func (s *shopServer) static(w http.ResponseWriter, r *http.Request) {
	if !allowMethods(w, r, http.MethodGet, http.MethodHead) {
		return
	}
	name, allowed := staticPath(r.URL.Path)
	if !allowed {
		http.NotFound(w, r)
		return
	}
	file, err := s.site.Open(name)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil || !info.Mode().IsRegular() {
		http.NotFound(w, r)
		return
	}
	data, err := io.ReadAll(file)
	if err != nil {
		http.Error(w, "Не удалось прочитать страницу.", http.StatusInternalServerError)
		return
	}
	ext := path.Ext(name)
	if name == "cart.html" || name == "order.html" {
		data = bytes.Replace(data, []byte("</head>"), []byte("  <meta name=\"socialmarket-cart-api\" content=\"enabled\">\n</head>"), 1)
	}

	w.Header().Set("Content-Type", staticTypes[ext])
	w.Header().Set("X-Content-Type-Options", "nosniff")
	http.ServeContent(w, r, name, info.ModTime(), bytes.NewReader(data))
}

func formatRubles(value int64) string {
	digits := fmt.Sprintf("%d", value)
	for position := len(digits) - 3; position > 0; position -= 3 {
		digits = digits[:position] + "\u202f" + digits[position:]
	}
	return digits + "\u00a0₽"
}
