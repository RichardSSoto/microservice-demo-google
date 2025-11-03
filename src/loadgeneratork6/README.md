# k6 Load Testing Service

This directory contains the k6 load testing script for simulating user activity against the microservices demo application.

## Usage

1. Install [k6](https://k6.io/docs/getting-started/installation/) on your system.
2. Run the test:
   ```powershell
   k6 run .\k6-loadtest.js --env BASE_URL=http://localhost:8080
   ```
   Replace `BASE_URL` with the target frontend URL if different.

## Scenarios Covered
- Set currency
- Browse products
- Add to cart
- View cart
- Checkout
- Empty cart
- Logout
- Simulates random user behavior and load patterns

## Failure Simulation
To simulate service failures, you can:
- Point `BASE_URL` to a service with known issues
- Temporarily scale down or stop backend services during the test
- Use k6 thresholds to trigger alerts on error rates or latency

## Observability Integration
- Metrics are exported to stdout and can be scraped by Prometheus if k6 is run in container mode.
- Alerts and dashboards should reflect load test activity and failures.

## Customization
- Edit `k6-loadtest.js` to add more scenarios or adjust load profiles.
- Use k6 options to change stages, thresholds, or environment variables.

## References
- [k6 Documentation](https://k6.io/docs/)
- [Microservices Demo](https://github.com/GoogleCloudPlatform/microservices-demo)
