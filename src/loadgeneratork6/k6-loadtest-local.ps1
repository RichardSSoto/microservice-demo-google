# PowerShell script to run k6 load test locally
$env:BASE_URL = "http://localhost:8080"
k6 run .\k6-loadtest.js
