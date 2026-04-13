# Test Chat API Script

# Generate a unique email for testing
$timestamp = Get-Date -Format "yyyyMMddHHmmss"
$testEmail = "test.user.$timestamp@test.example.com"
$testPassword = "TestPass@123"

$serverUrl = "http://localhost:5000"

# Test registration
Write-Host "Testing registration with email: $testEmail" -ForegroundColor Green
$regResponse = Invoke-WebRequest -Uri "$serverUrl/api/auth/signup" `
  -Method Post `
  -Headers @{"Content-Type"="application/json"} `
  -Body (ConvertTo-Json @{
    email = $testEmail
    password = $testPassword
    name = "Test User"
  }) `
  -SessionVariable session `
  -UseBasicParsing `
  -ErrorAction SilentlyContinue

if ($regResponse.StatusCode -eq 200 -or $regResponse.StatusCode -eq 201) {
  Write-Host "[OK] Registration successful" -ForegroundColor Green
}
else {
  Write-Host "[FAIL] Registration failed: $($regResponse.StatusCode)" -ForegroundColor Yellow
  Write-Host "Response: $($regResponse.Content)" -ForegroundColor Yellow
}

# Now test login
Write-Host "`nTesting login..." -ForegroundColor Green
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

if ($loginResponse.StatusCode -eq 200) {
  Write-Host "[OK] Login successful" -ForegroundColor Green
  $user = ($loginResponse.Content | ConvertFrom-Json).user
  Write-Host "User ID: $($user._id)"
}
else {
  Write-Host "[FAIL] Login failed: $($loginResponse.StatusCode)" -ForegroundColor Red
  exit 1
}

# Create a test conversation
Write-Host "`nCreating conversation..." -ForegroundColor Green
$convResponse = Invoke-WebRequest -Uri "$serverUrl/api/conversations" `
  -Method Post `
  -Headers @{"Content-Type"="application/json"} `
  -Body (ConvertTo-Json @{ title = "Test Chat" }) `
  -WebSession $session `
  -UseBasicParsing `
  -ErrorAction SilentlyContinue

if ($convResponse.StatusCode -eq 200) {
  Write-Host "[OK] Conversation created" -ForegroundColor Green
  $convo = ($convResponse.Content | ConvertFrom-Json).conversation
  $convId = $convo._id
  Write-Host "Conversation ID: $convId"
}
else {
  Write-Host "[FAIL] Conversation creation failed: $($convResponse.StatusCode)" -ForegroundColor Red
  Write-Host "Response: $($convResponse.Content)" -ForegroundColor Yellow
  exit 1
}

# Test chat streaming
Write-Host "`nTesting chat stream..." -ForegroundColor Green
$streamUrl = "$serverUrl/api/chat/stream"

$headers = @{
  "Content-Type" = "application/json"
}

# Add session cookies
$cookies = $session.Cookies.GetCookieHeader($streamUrl)
if ($cookies) {
  $headers["Cookie"] = $cookies
}

$requestBody = ConvertTo-Json @{
  conversationId = $convId
  messages = @(
    @{
      role = "user"
      content = "Hello, how are you?"
    }
  )
  timezone = "UTC"
}

Write-Host "Request URL: $streamUrl" -ForegroundColor Yellow
Write-Host "Request body: $requestBody" -ForegroundColor Yellow

try {
  $streamResponse = Invoke-WebRequest -Uri $streamUrl `
    -Method Post `
    -Headers $headers `
    -Body $requestBody `
    -WebSession $session `
    -UseBasicParsing `
    -ErrorAction SilentlyContinue

  Write-Host "Response Status: $($streamResponse.StatusCode)" -ForegroundColor Green
  Write-Host "Response Headers:" -ForegroundColor Yellow
  $streamResponse.Headers | Format-Table -AutoSize

  Write-Host "`nResponse Content (first 500 chars):" -ForegroundColor Yellow
  $content = $streamResponse.Content
  if ($content.Length -gt 500) {
    Write-Host $content.Substring(0, 500) -ForegroundColor Cyan
    Write-Host "`n... (truncated)" -ForegroundColor Gray
  }
  else {
    Write-Host $content -ForegroundColor Cyan
  }
}
catch {
  Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
  if ($_.Exception.Response) {
    Write-Host "Status Code: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    Write-Host "Response: $($_.Exception.Response | ConvertFrom-Json | ConvertTo-Json)" -ForegroundColor Yellow
  }
}

Write-Host "`nTest complete" -ForegroundColor Green
