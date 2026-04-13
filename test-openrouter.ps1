$apiKey = "57cf7efd972fbfab9b786178f2ef6cae749f23583a2fe9f72465a934e25cfc89"
$apiUrl = "https://openrouter.ai/api/v1/chat/completions"

Write-Host "Testing OpenRouter API with key: $($apiKey.Substring(0, 10))..." -ForegroundColor Green

$headers = @{
  "Authorization" = "Bearer $apiKey"
  "Content-Type" = "application/json"
  "HTTP-Referer" = "http://localhost"
  "X-Title" = "Test"
}

$body = ConvertTo-Json @{
  model = "google/gemini-2.5-flash-lite-preview-09-2025"
  messages = @(
    @{
      role = "user"
      content = "Hello, say 'API Working' if you can see this."
    }
  )
}

Write-Host "Headers:" -ForegroundColor Yellow
$headers | Format-Table -AutoSize

Write-Host "`nRequest body:" -ForegroundColor Yellow  
$body

Write-Host "`nSending request to OpenRouter..." -ForegroundColor Green

try {
  $response = Invoke-WebRequest -Uri $apiUrl `
    -Method Post `
    -Headers $headers `
    -Body $body `
    -UseBasicParsing `
    -TimeoutSec 30

  Write-Host "Status: $($response.StatusCode)" -ForegroundColor Green
  Write-Host "Response:" -ForegroundColor Cyan
  $response.Content | ConvertFrom-Json | ConvertTo-Json
}
catch {
  Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
  if ($_.Exception.Response) {
    Write-Host "Status: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    $errorBody = $_.Exception.Response.GetResponseStream()
    $reader = New-Object System.IO.StreamReader($errorBody)
    $errorContent = $reader.ReadToEnd()
    Write-Host "Error Response:" -ForegroundColor Yellow
    Write-Host $errorContent
  }
}
