# Test News Summarization API

$serverUrl = "http://localhost:5000"

# Register a test user
Write-Host "Registering test user..." -ForegroundColor Green
$timestamp = Get-Date -Format "yyyyMMddHHmmss"
$testEmail = "newstest.$timestamp@example.com"
$testPassword = "TestPass@123"

$regResponse = Invoke-WebRequest -Uri "$serverUrl/api/auth/signup" `
  -Method Post `
  -Headers @{"Content-Type"="application/json"} `
  -Body (ConvertTo-Json @{
    email = $testEmail
    password = $testPassword
    name = "News Tester"
  }) `
  -SessionVariable session `
  -UseBasicParsing `
  -ErrorAction SilentlyContinue

Write-Host "Registration: $($regResponse.StatusCode)" -ForegroundColor Green

# Login
Write-Host "`nLogging in..." -ForegroundColor Green
$loginResponse = Invoke-WebRequest -Uri "$serverUrl/api/auth/login" `
  -Method Post `
  -Headers @{"Content-Type"="application/json"} `
  -Body (ConvertTo-Json @{
    email = $testEmail
    password = $testPassword
  }) `
  -SessionVariable session `
  -UseBasicParsing `
  -ErrorAction SilentlyContinue

Write-Host "Login: $($loginResponse.StatusCode)" -ForegroundColor Green

# Test: Get stored news (should be empty at first)
Write-Host "`n--- Testing GET /api/news (empty) ---" -ForegroundColor Yellow
$getNewsResponse = Invoke-WebRequest -Uri "$serverUrl/api/news" `
  -Method Get `
  -WebSession $session `
  -UseBasicParsing `
  -ErrorAction SilentlyContinue

Write-Host "Status: $($getNewsResponse.StatusCode)" -ForegroundColor Green
$newsData = $getNewsResponse.Content | ConvertFrom-Json
Write-Host "Stored articles: $($newsData.count)" -ForegroundColor Cyan

# Test: Summarize news articles
Write-Host "`n--- Testing POST /api/news/summarize ---" -ForegroundColor Yellow
Write-Host "Fetching and summarizing technology news (this may take 30-60 seconds)..." -ForegroundColor Green

$summarizeResponse = Invoke-WebRequest -Uri "$serverUrl/api/news/summarize" `
  -Method Post `
  -Headers @{"Content-Type"="application/json"} `
  -Body (ConvertTo-Json @{
    category = "technology"
    count = 3
  }) `
  -WebSession $session `
  -UseBasicParsing `
  -TimeoutSec 120 `
  -ErrorAction SilentlyContinue

Write-Host "Status: $($summarizeResponse.StatusCode)" -ForegroundColor Green
$summaryData = $summarizeResponse.Content | ConvertFrom-Json

Write-Host "Summarized articles: $($summaryData.count)" -ForegroundColor Cyan
Write-Host "`nArticles:" -ForegroundColor Yellow

foreach ($article in $summaryData.articles) {
  Write-Host "`n[Article]" -ForegroundColor Cyan
  Write-Host "Title: $($article.title)" -ForegroundColor White
  Write-Host "Source: $($article.source)" -ForegroundColor Gray
  Write-Host "Summary: $($article.summary)" -ForegroundColor Green
  Write-Host "Sentiment: $($article.sentiment)" -ForegroundColor Magenta
  if ($article.keyPoints) {
    Write-Host "Key Points:" -ForegroundColor Yellow
    foreach ($point in $article.keyPoints) {
      Write-Host "  • $point"
    }
  }
}

# Test: Get stored news again
Write-Host "`n--- Testing GET /api/news (with data) ---" -ForegroundColor Yellow
$getNews2Response = Invoke-WebRequest -Uri "$serverUrl/api/news" `
  -Method Get `
  -WebSession $session `
  -UseBasicParsing `
  -ErrorAction SilentlyContinue

Write-Host "Status: $($getNews2Response.StatusCode)" -ForegroundColor Green
$newsData2 = $getNews2Response.Content | ConvertFrom-Json
Write-Host "Stored articles: $($newsData2.count)" -ForegroundColor Cyan

Write-Host "`nNews API tests complete!" -ForegroundColor Green
