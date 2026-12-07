# Testing & Deployment Guide

This guide covers running and verifying the **Meranti General Hospital Bed Management Agent** after pushing to GitHub, either in **GitHub Codespaces** or on **another local computer**.

---

## 1. Setup & Test Using GitHub Codespaces

### Prerequisites
- Select a Codespace machine type with at least **4 vCPUs and 16 GB RAM** (required for `granite-4.2-3b-Q4_K_M.gguf` + `llama-server`).
- Ensure Docker-in-Docker is available (standard in default GitHub Codespaces).

### Steps
1. **Open the repository in Codespaces** from GitHub (**Code → Codespaces → Create codespace on main**).
2. **Download the local model** (~2.1 GB):
   ```bash
   make model
   ```
3. **Build and start the sovereign stack** (matching the assessment spec):
   ```bash
   docker compose build --pull
   docker compose up -d --no-build
   ```
4. **Verify service health**:
   ```bash
   curl -i http://localhost:6789/healthz
   curl -i http://localhost:6789/readyz
   ```
   Wait until `/readyz` returns `HTTP/1.1 200 OK` (`{"status":"ready","provider":"llama"}`).
5. **Open the Workbench**:
   - In VS Code / Codespaces **Ports** tab, forward port `6789` and open it in the browser.
   - Run the 5 sample tasks, test `Concurrency Test (3x)`, and inspect `docker compose logs -f llm-server`.

---

## 2. Setup, Pull & Run on Another Local Computer

### Prerequisites
- **Git** (with SSH key configured for GitHub, or HTTPS)
- **Docker Engine** + **Docker Compose v2** (`docker compose version`)
- **GNU Make** and **curl**
- *(Optional, for local unit/integration tests)* **Node.js 22+**

### Steps
1. **Clone the repository**:
   ```bash
   git clone git@github.com:leekwan1582-at/aiap26-sovereign-sow-lee-kwan-680J.git
   cd aiap26-sovereign-sow-lee-kwan-680J
   ```
2. **Download the model**:
   ```bash
   make model
   ```
3. **Build and start the containers**:
   ```bash
   docker compose build --pull
   docker compose up -d --no-build
   ```
4. **Verify API & Run Tests**:
   ```bash
   # Liveness & readiness
   curl -s http://localhost:6789/healthz
   curl -s http://localhost:6789/readyz

   # Sample agent run
   curl -X POST http://localhost:6789/v1/agent/runs \
     -H "Content-Type: application/json" \
     -d '{"task":"How many HDU beds are free in the East Wing?"}'
   ```
   If Node.js 22+ is installed locally, you can also run the unit/integration suite:
   ```bash
   npm ci
   npm test
   ```
5. **Stop the stack**:
   ```bash
   make down
   ```
