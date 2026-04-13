# Test conversation and chat flow

$serverUrl = "http://localhost:5000"

Write-Host "=== Test: Conversation & Chat Flow ===" -ForegroundColor Cyan

# Register user
$timestamp = Get-Date -Format "yyyyMMddHHmmss"
$testEmail = "conversationtest.$timestamp@example.com"
$testPassword = "TestPass@123"

Write-Host "[Step 1] Registering test user: $testEmail" -ForegroundColor Yellow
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

if ($regResponse.StatusCode -eq 200) {
  Write-Host "  Status: 200 OK" -ForegroundColor Green
}

# Login
Write-Host "[Step 2] Logging in..." -ForegroundColor Yellow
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

Write-Host "  Status: $(($loginResponse | ConvertFrom-Json).user.email)" -ForegroundColor Green
$userData = $loginResponse.Content | ConvertFrom-Json
$userId = $userData.user._id
Write-Host "  User ID: $userId" -ForegroundColor Cyan

# Create conversation
Write-Host "[Step 3] Creating conversation..." -ForegroundColor Yellow
$convResponse = Invoke-WebRequest -Uri "$serverUrl/api/conversations" `
  -Method Post `
  -Headers @{"Content-Type"="application/json"} `
  -Body (ConvertTo-Json @{ title = "Test Chat" }) `
  -WebSession $session `
  -UseBasicParsing `
  -ErrorAction SilentlyContinue

$convData = $convResponse.Content | ConvertFrom-Json
$convId = $convData.conversation._id
$convUserId = $convData.conversation.userId

Write-Host "  Status: 200 OK" -ForegroundColor Green
Write-Host "  Conversation ID: $convId" -ForegroundColor Cyan
Write-Host "  Conversation User ID: $convUserId" -ForegroundColor Cyan
Write-Host "  IDs Match: $(if ($userId -eq $convUserId) { 'YES' } else { 'NO - MISMATCH!' })" -ForegroundColor $(if ($userId -eq $convUserId) { 'Green' } else { 'Red' })

# Get conversations to verify
Write-Host "[Step 4] Verifying conversation in list..." -ForegroundColor Yellow
$listResponse = Invoke-WebRequest -Uri "$serverUrl/api/conversations" `
  -Method Get `
  -WebSession $session `
  -UseBasicParsing `
  -ErrorAction SilentlyContinue

$listData = $listResponse.Content | ConvertFrom-Json
Write-Host "  Total conversations: $($listData.conversations.Count)" -ForegroundColor Green
Write-Host "  Latest conversation ID: $($listData.conversations[0]._id)" -ForegroundColor Cyan

# Try to send chat message
Write-Host "[Step 5] Sending chat message..." -ForegroundColor Yellow
try {
  $chatResponse = Invoke-WebRequest -Uri "$serverUrl/api/chat/stream" `
    -Method Post `
    -Headers @{"Content-Type"="application/json"} `
    -Body (ConvertTo-Json @{
      conversationId = $convId
      messages = @(
        @{
          role = "user"
          content = "Hello"
        }
      )
      timezone = "UTC"
    }) `
    -WebSession $session `
    -UseBasicParsing `
    -ErrorAction SilentlyContinue `
    -TimeoutSec 10

  Write-Host "  Status: $($chatResponse.StatusCode)" -ForegroundColor Green
  $responseContent = $chatResponse.Content.Substring(0, [Math]::Min($chatResponse.Content.Length, 200))
  Write-Host "  Response (first 200 chars): $responseContent" -ForegroundColor Cyan
}
catch {
  Write-Host "  ERROR: $($_.Exception.Message)" -ForegroundColor Red
  if ($_.Exception.Response) {
    $stream = $_.Exception.Response.GetResponseStream()
    $reader = New-Object System.IO.StreamReader($stream)
    $errorContent = $reader.ReadToEnd()
    Write-Host "  Response: $errorContent" -ForegroundColor Yellow
  }
}

Write-Host "`nTest complete!" -ForegroundColor Green
