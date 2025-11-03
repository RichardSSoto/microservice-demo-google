# k6 Dockerfile for load testing
FROM node:18
WORKDIR /app
COPY package.json .
RUN npm install
# Install k6 from official Linux package
RUN apt-get update && apt-get install -y wget curl && \
	wget https://github.com/grafana/k6/releases/download/v0.47.0/k6-v0.47.0-linux-amd64.deb && \
	dpkg -i k6-v0.47.0-linux-amd64.deb && \
	rm k6-v0.47.0-linux-amd64.deb

# Install kubectl
RUN curl -LO "https://dl.k8s.io/release/$(curl -L -s https://dl.k8s.io/release/stable.txt)/bin/linux/amd64/kubectl" && \
	chmod +x kubectl && \
	mv kubectl /usr/local/bin/

# Create protos directory and copy proto files for gRPC testing
RUN mkdir -p /app/protos

COPY . .
EXPOSE 3100
CMD ["node", "server.js"]
